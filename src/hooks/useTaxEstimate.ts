import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { loadYearRows } from '../app/historyImport';
import { estimateTax, type TaxResult } from '../core/tax';
import type { YearRow } from '../core/years';

export type TaxSettings = { id?: string; employment_taxable: number; withheld_tax: number; familienbonus: number; reserve_rate: number };
const DEFAULTS: TaxSettings = { employment_taxable: 0, withheld_tax: 0, familienbonus: 0, reserve_rate: 0.4 };

// Einmal laden, von Heute und Klickwerk gemeinsam genutzt
let rowsPromise: Promise<YearRow[]> | null = null;
export const loadRows = () => (rowsPromise ||= loadYearRows().then((r) => r.rows).catch((e) => { rowsPromise = null; throw e; }));
export const invalidateYearRows = () => { rowsPromise = null; };

export interface TaxEstimate {
  income: number; costs: number; profitSoFar: number; profit: number; svsPaid: number; firmPerMonth: number;
  est: TaxResult;
}

/** Steuer- und SVS-Schätzung fürs laufende Jahr aus echten Buchungen und den gespeicherten Angaben. */
export function useTaxEstimate() {
  const year = new Date().getFullYear();
  const [rows, setRows] = useState<YearRow[] | null>(null);
  const [settings, setSettings] = useState<TaxSettings>(DEFAULTS);

  useEffect(() => {
    loadRows().then((r) => setRows(r.filter((x) => x.date.startsWith(String(year))))).catch(() => setRows([]));
    supabase.from('tax_settings').select('*').eq('year', year).maybeSingle().then(({ data }) => {
      if (data) setSettings({ id: data.id, employment_taxable: Number(data.employment_taxable), withheld_tax: Number(data.withheld_tax), familienbonus: Number(data.familienbonus), reserve_rate: Number(data.reserve_rate) });
    });
  }, [year]);

  const calc = useMemo<TaxEstimate | null>(() => {
    if (!rows) return null;
    const firma = rows.filter((r) => r.area === 'firma' && r.group !== 'transfer');
    const income = firma.filter((r) => r.group === 'einnahme').reduce((a, r) => a + r.amount, 0);
    const costs = firma.filter((r) => r.group === 'ausgabe').reduce((a, r) => a - r.amount, 0);
    const svsPaid = firma.filter((r) => /svs/i.test(r.category)).reduce((a, r) => a - r.amount, 0);
    const now = new Date();
    const monthsDone = now.getMonth() + now.getDate() / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const since = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate()).toISOString().slice(0, 10);
    const recentProfit = firma.filter((r) => r.date >= since).reduce((a, r) => a + r.amount, 0);
    const profitSoFar = income - costs;
    const profit = profitSoFar + Math.max(0, recentProfit / 3) * Math.max(0, 12 - monthsDone);
    const est = estimateTax({ employmentTaxable: settings.employment_taxable, withheldTax: settings.withheld_tax, profit, svsPaid, familienbonus: settings.familienbonus });
    return { income, costs, profitSoFar, profit, svsPaid, firmPerMonth: income / Math.max(1, monthsDone), est };
  }, [rows, settings]);

  const save = async (next: Omit<TaxSettings, 'id'>, familyId: string | null) => {
    const { data } = await supabase.from('tax_settings').upsert({ year, ...next, family_id: familyId }, { onConflict: 'created_by,year' }).select('*').single();
    if (data) setSettings({ id: data.id, ...next });
  };

  return { year, settings, calc, save };
}
