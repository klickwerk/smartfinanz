import { supabase } from '../lib/supabaseClient';
import { learnPattern } from '../core/bank';
import { monthProgress, type MonthProgress, type ReviewItem } from '../core/review';
import { invalidateYearRows } from '../hooks/useTaxEstimate';
import { invalidateFirmaRows } from './firmaRows';

const bankGroup = (r: { kind_of: string | null; amount: number }): ReviewItem['group'] =>
  r.kind_of === 'transfer' ? 'transfer' : Number(r.amount) > 0 ? 'einnahme' : 'ausgabe';

async function pages<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await query(from, from + 999);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** Fortschritt aller Monate (leichte Abfrage: nur Datum, Stempel und was für die Sicherheit zählt). */
export async function loadProgress(): Promise<MonthProgress[]> {
  const [bank, hist] = await Promise.all([
    pages<any>((a, b) => supabase.from('bank_transactions').select('booking_date, amount, reviewed_at, review_state, category, classified_by, kind_of').neq('review_state', 'ignored').order('booking_date').range(a, b)),
    pages<any>((a, b) => supabase.from('history_transactions').select('date, reviewed_at, category, edited_by, grp').order('date').range(a, b)),
  ]);
  return monthProgress([
    ...bank.map((r) => ({ source: 'bank' as const, date: r.booking_date, reviewedAt: r.reviewed_at, state: r.review_state, category: r.category, by: r.classified_by, group: bankGroup(r) })),
    ...hist.map((r) => ({ source: 'history' as const, date: r.date, reviewedAt: r.reviewed_at, state: null, category: r.category, by: r.edited_by, group: r.grp })),
  ]);
}

/** Alle Buchungen eines Monats aus Bank und Verlauf. */
export async function loadMonth(key: string): Promise<ReviewItem[]> {
  const [y, m] = key.split('-').map(Number);
  const from = `${key}-01`;
  const to = new Date(y, m, 1).toISOString().slice(0, 10);
  const [bank, hist, accs] = await Promise.all([
    supabase.from('bank_transactions').select('id, booking_date, amount, counterparty, remittance, account_id, kind_of, category, ring, person_id, project, budget_id, classified_by, review_state, reviewed_at')
      .gte('booking_date', from).lt('booking_date', to).neq('review_state', 'ignored').limit(2000),
    supabase.from('history_transactions').select('id, date, amount, counterparty, remittance, account, grp, category, area, project, edited_by, reviewed_at')
      .gte('date', from).lt('date', to).limit(2000),
    supabase.from('bank_accounts').select('id, bank_connections(aspsp_name)'),
  ]);
  const accName = new Map((accs.data || []).map((a: any) => [a.id, a.bank_connections?.aspsp_name || 'Bank']));
  return [
    ...(bank.data || []).map((r: any): ReviewItem => ({
      source: 'bank', id: r.id, date: r.booking_date, amount: Number(r.amount), counterparty: r.counterparty, remittance: r.remittance,
      account: accName.get(r.account_id) || 'Bank', group: bankGroup(r), category: r.kind_of === 'transfer' ? 'Umbuchung' : r.category,
      area: r.ring === 'firma' || r.project ? 'firma' : 'privat', project: r.project, personId: r.person_id, budgetId: r.budget_id, ring: r.ring,
      by: r.classified_by, state: r.review_state, reviewedAt: r.reviewed_at,
    })),
    ...(hist.data || []).map((r: any): ReviewItem => ({
      source: 'history', id: r.id, date: r.date, amount: Number(r.amount), counterparty: r.counterparty, remittance: r.remittance, account: r.account,
      group: r.grp, category: r.category, area: r.area, project: r.project, personId: null, budgetId: null, ring: null,
      by: r.edited_by, state: null, reviewedAt: r.reviewed_at,
    })),
  ];
}

/** Als geprüft (oder wieder offen) markieren. */
export async function setReviewed(items: Pick<ReviewItem, 'source' | 'id'>[], reviewed = true) {
  const at = reviewed ? new Date().toISOString() : null;
  for (const source of ['bank', 'history'] as const) {
    const ids = items.filter((i) => i.source === source).map((i) => i.id);
    for (let i = 0; i < ids.length; i += 200) {
      const { error } = await supabase.from(source === 'bank' ? 'bank_transactions' : 'history_transactions').update({ reviewed_at: at }).in('id', ids.slice(i, i + 200));
      if (error) throw new Error(error.message);
    }
  }
}

export interface HistoryEdit { group: ReviewItem['group']; category: string; area: 'privat' | 'firma'; project: string | null }

/**
 * Importierte Buchung umordnen. Mit "künftig immer so" auch alle noch ungeprüften Buchungen
 * desselben Empfängers im Verlauf, dazu eine Regel für künftige Bankumsätze.
 */
export async function saveHistoryEdit(item: ReviewItem, e: HistoryEdit, learn: boolean, familyId: string | null) {
  const patch = { grp: e.group, category: e.group === 'transfer' ? 'Umbuchung' : e.category.trim(), area: e.area, project: e.area === 'firma' ? e.project : null, edited_by: 'du' };
  await supabase.from('history_transactions').update({ ...patch, reviewed_at: new Date().toISOString() }).eq('id', item.id);
  let others = 0;
  if (learn && item.counterparty) {
    const { data } = await supabase.from('history_transactions').update(patch).eq('counterparty', item.counterparty).is('reviewed_at', null).neq('id', item.id).select('id');
    others = data?.length || 0;
    const pattern = learnPattern(item);
    if (pattern.length >= 3) {
      await supabase.from('bank_rules').insert({
        pattern, kind_of: e.group === 'transfer' ? 'transfer' : e.group === 'einnahme' ? 'income' : 'expense',
        category: patch.category, ring: e.area === 'firma' ? 'firma' : null, project: patch.project, family_id: familyId,
      });
    }
  }
  invalidateYearRows();
  invalidateFirmaRows();
  return others;
}

/** Ungeprüfte Buchungen im laufenden Monat und insgesamt (für Heute und Monat). */
export async function reviewCounts(): Promise<{ month: number; total: number; all: number }> {
  const start = new Date();
  const monthStart = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-01`;
  const [m, b, h] = await Promise.all([
    supabase.from('bank_transactions').select('id', { count: 'exact', head: true }).gte('booking_date', monthStart).is('reviewed_at', null).neq('review_state', 'ignored'),
    supabase.from('bank_transactions').select('id', { count: 'exact', head: true }).is('reviewed_at', null).neq('review_state', 'ignored'),
    supabase.from('history_transactions').select('id', { count: 'exact', head: true }).is('reviewed_at', null),
  ]);
  const [ab, ah] = await Promise.all([
    supabase.from('bank_transactions').select('id', { count: 'exact', head: true }).neq('review_state', 'ignored'),
    supabase.from('history_transactions').select('id', { count: 'exact', head: true }),
  ]);
  return { month: m.count || 0, total: (b.count || 0) + (h.count || 0), all: (ab.count || 0) + (ah.count || 0) };
}

/** Offene Vorschläge von Claude (noch nicht geprüft). */
export async function claudeSuggestions(): Promise<number> {
  const [b, h] = await Promise.all([
    supabase.from('bank_transactions').select('id', { count: 'exact', head: true }).eq('classified_by', 'claude').is('reviewed_at', null),
    supabase.from('history_transactions').select('id', { count: 'exact', head: true }).eq('edited_by', 'claude').is('reviewed_at', null),
  ]);
  return (b.count || 0) + (h.count || 0);
}

/** Alle offenen Claude-Vorschläge auf einmal übernehmen (als geprüft markieren). */
export async function acceptClaudeSuggestions() {
  const at = new Date().toISOString();
  const [b, h] = await Promise.all([
    supabase.from('bank_transactions').update({ reviewed_at: at }).eq('classified_by', 'claude').is('reviewed_at', null),
    supabase.from('history_transactions').update({ reviewed_at: at }).eq('edited_by', 'claude').is('reviewed_at', null),
  ]);
  if (b.error || h.error) throw new Error((b.error || h.error)!.message);
  invalidateYearRows();
  invalidateFirmaRows();
}
