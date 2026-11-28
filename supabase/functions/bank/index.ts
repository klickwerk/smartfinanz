// Supabase Edge Function "bank": Bankanbindung über Enable Banking (nur lesend, AIS).
//
// Aktionen (POST JSON { action, ... }, immer mit dem Token der angemeldeten Person):
//   aspsps      – Banken für Österreich (personal, AIS)
//   start       – Freigabe bei der Bank starten → { url }
//   callback    – Rücksprung mit code + state → Verbindung + Konten speichern, erster Abruf
//   sync        – Salden + Umsätze holen, mit geplanten Posten abgleichen
//   disconnect  – Freigabe bei Enable Banking beenden, Verbindung + importierte Bankumsätze löschen
//
// Secrets: ENABLEBANKING_KEY (RSA-Privatschlüssel), ENABLEBANKING_APP_ID (Application-ID).
import { createClient, SupabaseClient } from 'npm:@supabase/supabase-js@2.86.2';
import type { Transaction } from '../../../src/core/types.ts';
import { expandAll, isDoneWith, rowToBudget, rowToTransaction } from '../../../src/core/model.ts';
import { matchPlanned, normalizeTransaction, pickBalance, type BankTx } from '../../../src/core/bank.ts';

const API = 'https://api.enablebanking.com';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const APP_ID = (Deno.env.get('ENABLEBANKING_APP_ID') || '').trim();
const REDIRECT_URL = Deno.env.get('BANK_REDIRECT_URL') || 'https://financebaby.netlify.app/bank/callback';
const MAX_CONSENT_DAYS = 180;
const HISTORY_DAYS = 90;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// ---------- Enable Banking: JWT (RS256) ----------
const b64url = (data: Uint8Array | string) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

let keyPromise: Promise<CryptoKey> | null = null;
const signingKey = () => {
  if (!keyPromise) {
    const raw = (Deno.env.get('ENABLEBANKING_KEY') || '').replace(/-----[A-Z ]+-----/g, '').replace(/\\n|\s/g, '');
    const der = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
    keyPromise = crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  }
  return keyPromise;
};

async function ebToken() {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ typ: 'JWT', alg: 'RS256', kid: APP_ID }));
  const body = b64url(JSON.stringify({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: now, exp: now + 3600 }));
  const sig = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await signingKey(), new TextEncoder().encode(`${head}.${body}`)));
  return `${head}.${body}.${b64url(sig)}`;
}

class EbError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function eb(method: string, path: string, body?: unknown) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${await ebToken()}`, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  // deno-lint-ignore no-explicit-any
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { message: text }; }
  if (!res.ok) throw new EbError(res.status, data?.message || data?.detail || `Enable Banking ${res.status}`);
  return data;
}

// ---------- Hilfen ----------
const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const viennaToday = () => {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Vienna' }).format(new Date()).split('-').map(Number);
  return new Date(y, m - 1, d);
};

async function familyOf(db: SupabaseClient, userId: string): Promise<string | null> {
  const { data } = await db.from('family_members').select('family_id').eq('user_id', userId).limit(1);
  return data?.[0]?.family_id ?? null;
}

// ---------- Abruf + Abgleich ----------
async function syncConnection(db: SupabaseClient, userId: string, conn: { id: string; session_id: string; family_id: string | null; last_synced_at: string | null }) {
  const { data: accounts } = await db.from('bank_accounts').select('id, uid').eq('connection_id', conn.id);
  const since = new Date(Date.now() - HISTORY_DAYS * 86400000);
  if (conn.last_synced_at) {
    const last = new Date(new Date(conn.last_synced_at).getTime() - 10 * 86400000); // 10 Tage Überlappung für Nachbuchungen
    if (last > since) since.setTime(last.getTime());
  }
  let imported = 0;
  for (const acc of accounts || []) {
    const bal = pickBalance((await eb('GET', `/accounts/${acc.uid}/balances`))?.balances || []);
    if (bal) await db.from('bank_accounts').update({ balance: bal.amount, balance_type: bal.type, balance_at: bal.at || new Date().toISOString() }).eq('id', acc.id);

    const rows: BankTx[] = [];
    let key: string | null = null;
    for (let page = 0; page < 20; page++) {
      const q = new URLSearchParams({ date_from: isoDay(since) });
      if (key) q.set('continuation_key', key);
      const res = await eb('GET', `/accounts/${acc.uid}/transactions?${q}`);
      for (const raw of res?.transactions || []) {
        const t = normalizeTransaction(raw);
        if (t && t.status !== 'RJCT' && t.status !== 'CNCL') rows.push(t);
      }
      key = res?.continuation_key || null;
      if (!key) break;
    }
    if (rows.length) {
      const { data: inserted } = await db.from('bank_transactions')
        .upsert(rows.map((t) => ({ ...t, account_id: acc.id, family_id: conn.family_id })), { onConflict: 'account_id,external_key', ignoreDuplicates: true })
        .select('id');
      imported += inserted?.length || 0;
    }
  }
  await db.from('bank_connections').update({ last_synced_at: new Date().toISOString(), status: 'active', last_error: null }).eq('id', conn.id);
  return imported;
}

/** Neue Bankumsätze mit offenen geplanten Posten abgleichen und Treffer abhaken. */
async function reconcile(db: SupabaseClient) {
  const [tx, budgets, completions, fresh] = await Promise.all([
    db.from('transactions').select('*'),
    db.from('budgets').select('*'),
    db.from('occurrence_completions').select('occurrence_id'),
    db.from('bank_transactions').select('id, external_key, booking_date, amount, currency, counterparty, remittance, status, family_id').eq('review_state', 'new'),
  ]);
  const today = viennaToday();
  const isDone = isDoneWith(new Set((completions.data || []).map((c: { occurrence_id: string }) => c.occurrence_id)));
  const all = expandAll((tx.data || []).map(rowToTransaction), (budgets.data || []).map(rowToBudget), today);
  const open: Transaction[] = all.filter((t) => !isDone(t) && !t.isBudgetTransaction);
  const taken = new Set<string>();
  let matched = 0;
  for (const b of fresh.data || []) {
    const hit = matchPlanned({ ...b, amount: Number(b.amount) } as BankTx, open, taken);
    if (!hit) continue;
    taken.add(hit.id);
    if (hit.generatedFrom) {
      await db.from('occurrence_completions').upsert(
        { occurrence_id: hit.id, source_id: hit.generatedFrom, completed_date: b.booking_date, family_id: hit.familyId ?? null },
        { onConflict: 'occurrence_id,created_by' },
      );
    } else {
      await db.from('transactions').update({ status: 'completed', completed_date: b.booking_date }).eq('id', hit.id);
    }
    await db.from('bank_transactions').update({ review_state: 'matched', matched_id: hit.id }).eq('id', b.id);
    matched++;
  }
  return matched;
}

/** Kontostand in smartfinanz = Summe der verbundenen EUR-Konten. */
async function updateKonto(db: SupabaseClient, familyId: string | null) {
  const { data } = await db.from('bank_accounts').select('balance, currency, include_in_konto');
  const sum = (data || []).filter((a) => a.include_in_konto && (a.currency || 'EUR') === 'EUR' && a.balance !== null)
    .reduce((s, a) => s + Number(a.balance), 0);
  if (!data?.length) return null;
  const { data: existing } = await db.from('accounts').select('id').eq('kind', 'konto').limit(1);
  if (existing?.[0]) await db.from('accounts').update({ balance: sum }).eq('id', existing[0].id);
  else await db.from('accounts').insert({ name: 'Konto', kind: 'konto', balance: sum, family_id: familyId });
  return sum;
}

// ---------- Handler ----------
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Nur POST' }, 405);

  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return json({ error: 'Anmeldung nötig' }, 401);
  const db = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: u } = await db.auth.getUser(token);
  if (!u?.user) return json({ error: 'Anmeldung nötig' }, 401);
  const userId = u.user.id;

  if (!APP_ID || !Deno.env.get('ENABLEBANKING_KEY')) {
    return json({ error: 'not_configured', message: 'Die Bankanbindung ist noch nicht eingerichtet.' }, 503);
  }

  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { /* leer */ }

  try {
    switch (body.action) {
      case 'aspsps': {
        const res = await eb('GET', '/aspsps?country=AT&psu_type=personal&service=AIS');
        return json({
          aspsps: (res?.aspsps || []).map((a: Record<string, unknown>) => ({
            name: a.name, country: a.country, logo: a.logo, beta: a.beta, maximum_consent_validity: a.maximum_consent_validity,
          })),
        });
      }
      case 'start': {
        const name = String(body.aspsp_name || '');
        const country = String(body.country || 'AT');
        if (!name) return json({ error: 'Bank fehlt' }, 400);
        const maxSeconds = Number(body.maximum_consent_validity) || MAX_CONSENT_DAYS * 86400;
        const days = Math.max(1, Math.min(MAX_CONSENT_DAYS, Math.floor(maxSeconds / 86400) - 1));
        const state = crypto.randomUUID();
        await db.from('bank_auth_states').delete().lt('created_at', new Date(Date.now() - 3600_000).toISOString());
        const { error } = await db.from('bank_auth_states').insert({ state, aspsp_name: name, aspsp_country: country });
        if (error) throw new Error(error.message);
        const res = await eb('POST', '/auth', {
          access: { valid_until: new Date(Date.now() + days * 86400000).toISOString() },
          aspsp: { name, country },
          state,
          redirect_url: REDIRECT_URL,
          psu_type: 'personal',
          language: 'de',
        });
        return json({ url: res.url });
      }
      case 'callback': {
        const state = String(body.state || '');
        const code = String(body.code || '');
        const { data: st } = await db.from('bank_auth_states').select('*').eq('state', state).maybeSingle();
        if (!st || Date.now() - new Date(st.created_at).getTime() > 3600_000) return json({ error: 'Die Freigabe ist abgelaufen. Bitte starte sie noch einmal.' }, 400);
        await db.from('bank_auth_states').delete().eq('state', state);
        if (!code) return json({ error: String(body.error_description || body.error || 'Die Bank hat die Freigabe nicht erteilt.') }, 400);
        const session = await eb('POST', '/sessions', { code });
        const familyId = await familyOf(db, userId);
        const { data: conn, error } = await db.from('bank_connections').insert({
          session_id: session.session_id, aspsp_name: session.aspsp?.name || st.aspsp_name, aspsp_country: session.aspsp?.country || st.aspsp_country,
          valid_until: session.access?.valid_until || null, family_id: familyId,
        }).select('id, session_id, family_id, last_synced_at').single();
        if (error) throw new Error(error.message);
        const accRows = (session.accounts || []).map((a: Record<string, any>) => ({
          connection_id: conn.id, uid: a.uid, name: a.name || a.product || a.details || null,
          iban_last4: typeof a.account_id?.iban === 'string' ? a.account_id.iban.slice(-4) : null,
          currency: a.currency || 'EUR', family_id: familyId,
        }));
        if (accRows.length) await db.from('bank_accounts').insert(accRows);
        const imported = await syncConnection(db, userId, conn);
        const matched = await reconcile(db);
        const konto = await updateKonto(db, familyId);
        return json({ ok: true, bank: conn && session.aspsp?.name, accounts: accRows.length, imported, matched, konto });
      }
      case 'sync': {
        const { data: conns } = await db.from('bank_connections').select('id, session_id, family_id, last_synced_at, valid_until').eq('created_by', userId);
        let imported = 0;
        const problems: string[] = [];
        for (const c of conns || []) {
          if (c.valid_until && new Date(c.valid_until) < new Date()) {
            await db.from('bank_connections').update({ status: 'expired' }).eq('id', c.id);
            continue;
          }
          try {
            imported += await syncConnection(db, userId, c);
          } catch (e) {
            const msg = (e as Error).message;
            const expired = e instanceof EbError && (e.status === 401 || e.status === 403 || e.status === 422);
            await db.from('bank_connections').update({ status: expired ? 'expired' : 'error', last_error: msg.slice(0, 300) }).eq('id', c.id);
            problems.push(msg);
          }
        }
        const matched = await reconcile(db);
        const konto = await updateKonto(db, await familyOf(db, userId));
        return json({ ok: true, imported, matched, konto, problems });
      }
      case 'disconnect': {
        const id = String(body.connection_id || '');
        const { data: c } = await db.from('bank_connections').select('id, session_id').eq('id', id).eq('created_by', userId).maybeSingle();
        if (!c) return json({ error: 'Verbindung nicht gefunden' }, 404);
        try { await eb('DELETE', `/sessions/${c.session_id}`); } catch (e) { console.error('session delete', (e as Error).message); }
        await db.from('bank_connections').delete().eq('id', c.id); // Konten + importierte Bankumsätze per CASCADE
        return json({ ok: true });
      }
      default:
        return json({ error: 'Unbekannte Aktion' }, 400);
    }
  } catch (e) {
    console.error('bank error', (e as Error).message);
    const status = e instanceof EbError ? 502 : 500;
    return json({ error: (e as Error).message }, status);
  }
});
