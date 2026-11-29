import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { reviewCounts } from '../app/review';
import { useFinance } from '../app/FinanceContext';
import { loadRows } from '../hooks/useTaxEstimate';
import { categoryDeviations, priceChanges, type Deviation } from '../core/deviations';
import type { YearRow } from '../core/years';
import { Card } from '../ui/Glass';
import { IconChevronRight } from '../ui/icons';

/** Heute: Buchungen prüfen – immer sichtbar, solange noch etwas offen ist. */
export const PruefenCard = () => {
  const [c, setC] = useState<{ total: number; all: number } | null>(null);
  useEffect(() => { reviewCounts().then(setC).catch(() => setC(null)); }, []);
  if (!c) return null;
  const done = c.all - c.total;
  const pct = c.all ? Math.round((done / c.all) * 100) : 100;
  return (
    <a href="#/pruefen" className="glass rounded-[26px] px-4 py-3.5 flex items-center gap-3">
      <span className="flex-1 min-w-0 flex flex-col gap-1.5">
        <span className="text-[16px] font-bold">{c.total === 0 ? 'Alle Buchungen geprüft ✓' : 'Buchungen prüfen'}</span>
        <span className="text-[13px] text-ink-muted num">
          {c.total === 0 ? 'Alles ist richtig zugeordnet.' : `${c.total.toLocaleString('de-AT')} von ${c.all.toLocaleString('de-AT')} noch offen · Monat für Monat, mit Wischen oder Tasten`}
        </span>
        <span className="h-1.5 rounded-full bg-white/10 overflow-hidden" aria-label={`${pct} % geprüft`}>
          <span className="block h-full rounded-full bg-plus" style={{ width: `${pct}%` }} />
        </span>
      </span>
      <span className="text-[13px] font-bold num text-ink-muted">{pct} %</span>
      <IconChevronRight className="text-ink-faint" />
    </a>
  );
};

const LABEL: Record<Deviation['kind'], string> = { laufend: 'Diesen Monat mehr', letzter: 'Letzter Monat', neu: 'Neu', preis: 'Preis geändert' };

/** Heute: Was läuft anders als sonst? Kategorien über dem Schnitt und geänderte Fixkosten. */
export const Auffaellig = () => {
  const f = useFinance();
  const [rows, setRows] = useState<YearRow[] | null>(null);
  const [matches, setMatches] = useState<{ matchedId: string; amount: number; date: string }[]>([]);
  const [all, setAll] = useState(false);
  const [hidden, setHidden] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('fb-hidden-hints') || '[]'); } catch { return []; } });
  useEffect(() => {
    loadRows().then(setRows).catch(() => setRows([]));
    supabase.from('bank_transactions').select('matched_id, amount, booking_date').not('matched_id', 'is', null)
      .gte('booking_date', new Date(Date.now() - 100 * 86400000).toISOString().slice(0, 10)).limit(2000)
      .then(({ data }) => setMatches((data || []).map((r: any) => ({ matchedId: r.matched_id, amount: Number(r.amount), date: r.booking_date }))));
  }, []);
  const firma = useMemo(() => new Set(f.people.people.filter((p) => p.kind === 'firma').map((p) => p.id)), [f.people.people]);
  const list = useMemo(() => {
    if (!rows) return [];
    const plans = f.tx.transactions.filter((t) => !t.generatedFrom && t.type === 'expense' && t.recurrence && t.recurrence !== 'none' && !t.isBudgetTransaction)
      .map((t) => ({ id: t.id, title: t.title, amount: t.amount, area: (t.ring === 'firma' || (t.personId && firma.has(t.personId)) ? 'firma' : 'privat') as 'firma' | 'privat' }));
    return [...priceChanges(plans, matches), ...categoryDeviations(rows, new Date())].filter((d) => !hidden.includes(d.key));
  }, [rows, matches, f.tx.transactions, firma, hidden]);
  if (list.length === 0) return null;
  const shown = all ? list : list.slice(0, 3);
  const hide = (key: string) => {
    const next = [...hidden, key];
    setHidden(next);
    try { localStorage.setItem('fb-hidden-hints', JSON.stringify(next)); } catch { /* egal */ }
  };
  return (
    <Card className="rounded-[26px] overflow-hidden">
      <div className="px-4 pt-3.5 pb-1 text-[16px] font-bold">Auffällig <span className="text-ink-muted font-semibold">({list.length})</span></div>
      {shown.map((d) => (
        <div key={d.key} className="flex items-center gap-3 px-4 py-2.5 border-t border-white/[.08] first-of-type:border-t-0">
          <span className={`w-2 h-2 rounded-full flex-shrink-0 ${d.diff > 0 ? 'bg-firma-light' : 'bg-plus'}`} aria-hidden />
          <span className="flex-1 min-w-0">
            <span className="block text-[15px] font-semibold truncate">{d.title}{d.area === 'firma' && <span className="text-xs text-ink-muted font-normal"> · Firma</span>}</span>
            <span className="block text-xs text-ink-muted"><b className="font-semibold text-ink-soft">{LABEL[d.kind]}</b> · {d.text}</span>
          </span>
          <button type="button" onClick={() => hide(d.key)} className="text-xs text-ink-muted px-1 min-h-[44px]">Passt</button>
        </div>
      ))}
      {list.length > 3 && (
        <button type="button" onClick={() => setAll(!all)} className="w-full text-[14px] text-link font-semibold py-3 border-t border-white/[.08]">
          {all ? 'Weniger zeigen' : `Alle ${list.length} zeigen`}
        </button>
      )}
    </Card>
  );
};
