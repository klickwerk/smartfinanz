import { supabase } from '../lib/supabaseClient';
import { bankCutoff } from './historyImport';
import type { CompanyRow } from '../core/firma';

export type FirmaRow = CompanyRow & { source: 'bank' | 'history'; raw?: any };

let cache: Promise<FirmaRow[]> | null = null;
export const invalidateFirmaRows = () => { cache = null; };

/** Alle Firmenbuchungen ohne Umbuchungen: Verlauf vor der Bankanbindung, Bank ab dann. */
export function loadFirmaRows(): Promise<FirmaRow[]> {
  return (cache ||= (async () => {
    const cutoff = await bankCutoff();
    const out: FirmaRow[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('history_transactions').select('id, date, amount, counterparty, category, project, grp')
        .eq('area', 'firma').neq('grp', 'transfer').order('date').range(from, from + 999);
      if (error) throw new Error(error.message);
      for (const r of data || []) {
        if (cutoff && r.date >= cutoff) continue;
        out.push({ source: 'history', id: r.id, date: r.date, amount: Number(r.amount), counterparty: r.counterparty, category: r.category, project: r.project });
      }
      if (!data || data.length < 1000) break;
    }
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('bank_transactions')
        .select('id, booking_date, amount, counterparty, remittance, category, project, kind_of, budget_id, ring, person_id, review_state')
        .or('project.not.is.null,ring.eq.firma').order('booking_date').range(from, from + 999);
      if (error) throw new Error(error.message);
      for (const r of data || []) {
        if (r.kind_of === 'transfer' || r.review_state === 'ignored') continue;
        out.push({ source: 'bank', id: r.id, date: r.booking_date, amount: Number(r.amount), counterparty: r.counterparty, category: r.category, project: r.project, raw: r });
      }
      if (!data || data.length < 1000) break;
    }
    return out;
  })().catch((e) => { cache = null; throw e; }));
}
