import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';

export interface BankConnection {
  id: string;
  aspspName: string;
  status: 'active' | 'expired' | 'error';
  validUntil: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  createdBy: string;
}

export interface BankAccount {
  id: string;
  connectionId: string;
  name: string | null;
  ibanLast4: string | null;
  currency: string;
  balance: number | null;
  includeInKonto: boolean;
}

export interface BankItem {
  id: string;
  bookingDate: string;
  amount: number;
  currency: string;
  counterparty: string | null;
  remittance: string | null;
  accountId: string;
}

export interface Aspsp { name: string; country: string; logo?: string; beta?: boolean; maximum_consent_validity?: number }

const AUTO_SYNC_HOURS = 6;
const INBOX_DAYS = 14;

/** Ruft die Server-Funktion "bank" auf (Schlüssel für Enable Banking liegt nur dort). */
export async function callBank<T = Record<string, unknown>>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('bank', { body });
  if (error) {
    let message = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      const payload = ctx ? await ctx.json() : null;
      if (payload?.error === 'not_configured') message = 'not_configured';
      else if (payload?.error) message = payload.error;
    } catch { /* Body nicht lesbar */ }
    throw new Error(message);
  }
  return data as T;
}

export const useBank = (onChanged?: () => void) => {
  const { user } = useAuth();
  const [connections, setConnections] = useState<BankConnection[]>([]);
  const [accounts, setAccounts] = useState<BankAccount[]>([]);
  const [inbox, setInbox] = useState<BankItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const autoSynced = useRef(false);
  /** Tatsächliche Ausgaben je Budget und Monat (YYYY-MM) aus der Bank, positiv. */
  const [budgetActuals, setBudgetActuals] = useState<Map<string, Map<string, number>>>(new Map());
  /** Zählt hoch nach jedem Abruf – Anlass, offene Umsätze neu einzuordnen. */
  const [syncVersion, setSyncVersion] = useState(0);

  const load = useCallback(async () => {
    if (!user) return [];
    const now = new Date();
    const since = new Date(now.getFullYear(), now.getMonth() - 3, 1);
    const sinceIso = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, '0')}-01`;
    const [c, a, t, spent] = await Promise.all([
      supabase.from('bank_connections').select('*').order('created_at'),
      supabase.from('bank_accounts').select('*').order('created_at'),
      supabase.from('bank_transactions').select('id, account_id, booking_date, amount, currency, counterparty, remittance')
        // Nur Neues zeigen: Der Erstabruf holt 90 Tage Verlauf, der bleibt gespeichert, aber außerhalb der Inbox.
        .eq('review_state', 'new').gte('booking_date', new Date(Date.now() - INBOX_DAYS * 86400000).toISOString().slice(0, 10))
        .order('booking_date', { ascending: false }).limit(200),
      supabase.from('bank_transactions').select('budget_id, booking_date, amount').not('budget_id', 'is', null).gte('booking_date', sinceIso).limit(5000),
    ]);
    const actuals = new Map<string, Map<string, number>>();
    for (const r of (spent.data || []) as { budget_id: string; booking_date: string; amount: number }[]) {
      const m = actuals.get(r.budget_id) || new Map<string, number>();
      const key = r.booking_date.slice(0, 7);
      m.set(key, (m.get(key) || 0) - Number(r.amount));
      actuals.set(r.budget_id, m);
    }
    setBudgetActuals(actuals);
    const conns: BankConnection[] = (c.data || []).map((r: any) => ({
      id: r.id, aspspName: r.aspsp_name, status: r.status, validUntil: r.valid_until,
      lastSyncedAt: r.last_synced_at, lastError: r.last_error, createdBy: r.created_by,
    }));
    setConnections(conns);
    setAccounts((a.data || []).map((r: any) => ({
      id: r.id, connectionId: r.connection_id, name: r.name, ibanLast4: r.iban_last4, currency: r.currency || 'EUR',
      balance: r.balance === null ? null : Number(r.balance), includeInKonto: r.include_in_konto !== false,
    })));
    setInbox((t.data || []).map((r: any) => ({
      id: r.id, accountId: r.account_id, bookingDate: r.booking_date, amount: Number(r.amount), currency: r.currency || 'EUR',
      counterparty: r.counterparty, remittance: r.remittance,
    })));
    return conns;
  }, [user]);

  const sync = useCallback(async () => {
    setSyncing(true);
    setError(null);
    try {
      const res = await callBank<{ problems?: string[] }>({ action: 'sync' });
      if (res.problems?.length) setError('Eine Bank hat nicht geantwortet. Details stehen beim Konto.');
      onChanged?.();
      setSyncVersion((v) => v + 1);
    } catch (e) {
      setError((e as Error).message === 'not_configured' ? 'Die Bankanbindung ist noch nicht eingerichtet.' : (e as Error).message);
    } finally {
      await load();
      setSyncing(false);
    }
  }, [load, onChanged]);

  // Beim Öffnen der App nachladen, wenn der letzte Abruf älter als 6 Stunden ist.
  useEffect(() => {
    load().then((conns) => {
      if (autoSynced.current || !user) return;
      const mine = conns.filter((c) => c.createdBy === user.id && c.status === 'active');
      const stale = mine.some((c) => !c.lastSyncedAt || Date.now() - Date.parse(c.lastSyncedAt) > AUTO_SYNC_HOURS * 3600_000);
      if (stale) {
        autoSynced.current = true;
        sync();
      }
    });
  }, [load, sync, user]);

  const connect = async (aspsp: Aspsp) => {
    const res = await callBank<{ url: string }>({
      action: 'start', aspsp_name: aspsp.name, country: aspsp.country, maximum_consent_validity: aspsp.maximum_consent_validity,
    });
    window.location.href = res.url;
  };

  const disconnect = async (id: string) => {
    await callBank({ action: 'disconnect', connection_id: id });
    await load();
    onChanged?.();
  };

  const setIncluded = async (id: string, include: boolean) => {
    await supabase.from('bank_accounts').update({ include_in_konto: include }).eq('id', id);
    await load();
  };

  const resolve = async (id: string, state: 'booked' | 'ignored', matchedId?: string) => {
    setInbox((items) => items.filter((i) => i.id !== id));
    await supabase.from('bank_transactions').update({ review_state: state, matched_id: matchedId ?? null }).eq('id', id);
  };

  return { connections, accounts, inbox, syncing, error, sync, connect, disconnect, setIncluded, resolve, reload: load, budgetActuals, syncVersion };
};
