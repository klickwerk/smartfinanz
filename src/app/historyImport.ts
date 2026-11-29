import { supabase } from '../lib/supabaseClient';
import { classifyForYear, historyKey, parseStatementCsv } from '../core/history';
import type { YearRow } from '../core/years';

/** Ab diesem Tag liefert die Bankanbindung die Buchungen; davor zählt der Import. */
export async function bankCutoff(): Promise<string | null> {
  const { data } = await supabase.from('bank_transactions').select('booking_date').order('booking_date').limit(1);
  return data?.[0]?.booking_date ?? null;
}

/** Kontoname aus dem Dateinamen raten (N26, Revolut Privat/Business/Gemeinschaftskonto). */
export const guessAccount = (filename: string): string => {
  const f = filename.toLowerCase();
  if (f.includes('n26')) return 'N26';
  if (f.includes('revolut') && (f.includes('business') || f.includes('pro'))) return 'Revolut Business';
  if (f.includes('revolut') && (f.includes('gemeinschaft') || f.includes('joint'))) return 'Revolut Gemeinschaftskonto';
  if (f.includes('revolut')) return 'Revolut Privat';
  return '';
};

export interface ImportResult { read: number; added: number; skippedAfterCutoff: number; duplicates: number }

/**
 * Kontoauszug-CSV importieren: einordnen, ab Bankanbindung überspringen, Doppelte ignorieren.
 * Hat die Datei eine Spalte "Konto", gilt diese je Zeile, sonst das gewählte Konto.
 */
export async function importStatement(text: string, account: string, familyId: string | null, cutoff: string | null): Promise<ImportResult> {
  const parsed = parseStatementCsv(text);
  const seq = new Map<string, number>();
  const rows = [];
  let skipped = 0;
  for (const p of parsed) {
    const acc = p.account || account;
    if (!acc) throw new Error('Bitte ein Konto auswählen.');
    if (cutoff && p.date >= cutoff) { skipped++; continue; }
    const base = { account: acc, date: p.date, amount: p.amount, counterparty: p.counterparty, remittance: p.remittance };
    const k0 = historyKey(base, 0);
    const n = seq.get(k0) || 0;
    seq.set(k0, n + 1);
    const c = classifyForYear(p);
    rows.push({ ...base, key: historyKey(base, n), grp: c.group, category: c.category, area: c.area, project: c.project, family_id: familyId });
  }
  let added = 0;
  for (let i = 0; i < rows.length; i += 500) {
    const { data, error } = await supabase.from('history_transactions')
      .upsert(rows.slice(i, i + 500), { onConflict: 'created_by,key', ignoreDuplicates: true }).select('id');
    if (error) throw new Error(error.message);
    added += data?.length || 0;
  }
  return { read: parsed.length, added, skippedAfterCutoff: skipped, duplicates: rows.length - added };
}

/** Alle Buchungen für die Jahresübersicht: Import vor dem Stichtag, Bank ab dem Stichtag. */
export async function loadYearRows(): Promise<{ rows: YearRow[]; cutoff: string | null }> {
  const cutoff = await bankCutoff();
  const rows: YearRow[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('history_transactions')
      .select('id, date, amount, counterparty, account, grp, category, area').order('date').range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const r of data || []) {
      if (cutoff && r.date >= cutoff) continue;
      rows.push({ id: r.id, date: r.date, amount: Number(r.amount), counterparty: r.counterparty, account: r.account, group: r.grp, category: r.category, area: r.area });
    }
    if (!data || data.length < 1000) break;
  }
  const accNames = new Map<string, string>();
  const { data: accs } = await supabase.from('bank_accounts').select('id, name, connection_id, bank_connections(aspsp_name)');
  for (const a of (accs || []) as any[]) accNames.set(a.id, a.bank_connections?.aspsp_name || 'Bank');
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.from('bank_transactions')
      .select('id, booking_date, amount, counterparty, remittance, account_id, kind_of, review_state, category, ring, project, classified_by').order('booking_date').range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const r of data || []) {
      if (r.review_state === 'ignored') continue;
      const c = classifyForYear({ amount: Number(r.amount), counterparty: r.counterparty, remittance: r.remittance, date: r.booking_date });
      // Von dir oder Claude korrigierte Zuordnungen gehen vor
      if ((r.classified_by === 'du' || r.classified_by === 'claude') && r.category && r.kind_of !== 'transfer') {
        c.category = r.category;
        c.area = r.ring === 'firma' || r.project ? 'firma' : 'privat';
      }
      rows.push({
        id: r.id, date: r.booking_date, amount: Number(r.amount), counterparty: r.counterparty, account: accNames.get(r.account_id) || 'Bank',
        group: r.kind_of === 'transfer' ? 'transfer' : c.group, category: r.kind_of === 'transfer' ? 'Umbuchung' : c.category, area: c.area,
      });
    }
    if (!data || data.length < 1000) break;
  }
  return { rows, cutoff };
}
