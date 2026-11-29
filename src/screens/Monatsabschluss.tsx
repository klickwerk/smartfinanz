import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useFinance } from '../app/FinanceContext';
import { loadFirmaRows } from '../app/firmaRows';
import { closingMonth, closingSteps, type ClosingStep } from '../core/closing';
import { Sheet } from '../ui/Glass';
import { IconCheck } from '../ui/icons';
import { useReservePlan } from './Ruecklagen';

const monthName = (k: string) => new Date(`${k}-01T00:00:00`).toLocaleDateString('de-AT', { month: 'long' });

/** Daten und Zustand für den Monatsabschluss (null, wenn gerade keiner ansteht). */
export function useMonthClosing() {
  const f = useFinance();
  const month = useMemo(() => closingMonth(new Date()), []);
  const plan = useReservePlan();
  const [data, setData] = useState<{ firmaIncome: number; rate: number; unreviewed: number } | null>(null);
  const [row, setRow] = useState<{ id?: string; steps: Record<string, boolean>; closed_at: string | null }>({ steps: {}, closed_at: null });

  const load = useCallback(async () => {
    if (!month) return;
    const [y, m] = month.split('-').map(Number);
    const from = `${month}-01`;
    const to = new Date(y, m, 1).toISOString().slice(0, 10);
    const [rows, tax, rev, mc] = await Promise.all([
      loadFirmaRows().catch(() => []),
      supabase.from('tax_settings').select('reserve_rate').eq('year', y).maybeSingle(),
      supabase.from('bank_transactions').select('id', { count: 'exact', head: true }).gte('booking_date', from).lt('booking_date', to).is('reviewed_at', null).neq('review_state', 'ignored'),
      supabase.from('month_closings').select('id, steps, closed_at').eq('month', month).maybeSingle(),
    ]);
    const firmaIncome = rows.filter((r) => r.date >= from && r.date < to && r.amount > 0).reduce((s, r) => s + r.amount, 0);
    setData({ firmaIncome, rate: Number(tax.data?.reserve_rate ?? 0.4), unreviewed: rev.count || 0 });
    if (mc.data) setRow({ id: mc.data.id, steps: (mc.data.steps || {}) as Record<string, boolean>, closed_at: mc.data.closed_at });
  }, [month]);
  useEffect(() => { load(); }, [load]);

  const isCurrent = month === new Date().toISOString().slice(0, 7);
  const budgetsLeft = isCurrent ? f.budgets.filter((b) => b.isActive).reduce((s, b) => s + Math.max(0, b.budgetedAmount - Math.abs(b.spentAmount || 0)), 0) : 0;
  const steps: ClosingStep[] = data && month ? closingSteps({ month, firmaIncome: data.firmaIncome, reserveRate: data.rate, reservePerMonth: plan.perMonth, unreviewed: data.unreviewed, budgetsLeft }) : [];
  const isDone = (s: ClosingStep) => !!row.steps[s.id] || !!s.auto;
  const open = steps.filter((s) => !isDone(s)).length;

  const save = async (next: Record<string, boolean>, close = false) => {
    if (!month) return;
    const closed_at = close ? new Date().toISOString() : row.closed_at;
    setRow({ ...row, steps: next, closed_at });
    if (row.id) await supabase.from('month_closings').update({ steps: next, closed_at, updated_at: new Date().toISOString() }).eq('id', row.id);
    else {
      const { data: ins } = await supabase.from('month_closings').insert({ month, steps: next, closed_at, family_id: f.family.userFamilyId }).select('id').single();
      if (ins) setRow((r) => ({ ...r, id: ins.id }));
    }
  };
  const toggle = (id: string) => save({ ...row.steps, [id]: !row.steps[id] });
  const finish = () => save(Object.fromEntries(steps.map((s) => [s.id, true])), true);

  const due = !!month && !!data && !row.closed_at;
  return { month, label: month ? monthName(month) : '', steps, isDone, open, toggle, finish, due };
}

export const MonatsabschlussSheet = ({ c, open, onClose }: { c: ReturnType<typeof useMonthClosing>; open: boolean; onClose: () => void }) => (
  <Sheet open={open} onClose={onClose} title={`Monatsabschluss ${c.label}`}>
    <div className="text-[14px] text-ink-muted mx-1 -mt-1">Fünf Minuten, dann ist der Monat sauber abgeschlossen.</div>
    <div className="flex flex-col gap-2">
      {c.steps.map((s) => {
        const done = c.isDone(s);
        return (
          <div key={s.id} className="glass-inset rounded-[16px] px-3 py-2.5 flex items-start gap-3">
            <button type="button" onClick={() => !s.auto && c.toggle(s.id)} aria-label={`${s.title} erledigt`} aria-pressed={done}
              className={`mt-0.5 w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 border ${done ? 'bg-plus border-plus text-black' : 'border-white/30 text-transparent'}`}>
              <IconCheck size={15} />
            </button>
            <div className="flex-1 min-w-0">
              <div className={`text-[15px] font-semibold ${done ? 'line-through text-ink-muted' : ''}`}>{s.title}</div>
              <div className="text-[13px] text-ink-muted leading-snug">{s.detail}</div>
              {s.href && !done && <a href={s.href} onClick={onClose} className="text-[13px] text-link font-semibold inline-block mt-1 min-h-[32px]">Öffnen</a>}
            </div>
          </div>
        );
      })}
    </div>
    <button type="button" onClick={async () => { await c.finish(); onClose(); }} className="min-h-[48px] rounded-2xl bg-white/90 text-black font-bold">
      {c.open === 0 ? 'Monat abschließen' : `Trotzdem abschließen (${c.open} offen)`}
    </button>
  </Sheet>
);
