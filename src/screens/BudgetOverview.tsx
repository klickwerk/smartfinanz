import { useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { monthKey } from '../core/forecast';
import { Card, RING_COLOR } from '../ui/Glass';
import { euro } from '../ui/format';
import type { Budget } from '../types';

const prevKeys = (n: number) => {
  const d = new Date();
  return Array.from({ length: n }, (_, i) => monthKey(new Date(d.getFullYear(), d.getMonth() - 1 - i, 1)));
};

/** Ø der letzten 3 Monate aus der Bank (nur Monate mit Umsätzen). */
const average = (actuals: Map<string, number> | undefined) => {
  const vals = prevKeys(3).map((k) => actuals?.get(k)).filter((v): v is number => v !== undefined);
  return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
};

/** Budgets dieses Monats: ausgegeben (aus der Bank) gegen geplant, Rest pro Tag, Ø Vormonate. */
export const BudgetOverview = ({ compact, onOpen }: { compact?: boolean; onOpen?: (b: Budget) => void }) => {
  const f = useFinance();
  const [all, setAll] = useState(false);
  const today = new Date();
  const daysLeft = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() - today.getDate() + 1;
  const budgets = f.forecastInput.budgets.filter((b) => b.isActive)
    .map((b) => ({ b, spent: Math.abs(b.spentAmount || 0), avg: average(f.bank.budgetActuals.get(b.id)) }))
    .sort((x, y) => y.spent / Math.max(1, y.b.budgetedAmount) - x.spent / Math.max(1, x.b.budgetedAmount));
  if (!budgets.length) return null;
  const planned = budgets.reduce((s, x) => s + x.b.budgetedAmount, 0);
  const spent = budgets.reduce((s, x) => s + x.spent, 0);
  const shown = compact && !all ? budgets.slice(0, 4) : budgets;

  return (
    <Card className="rounded-[26px] overflow-hidden">
      <div className="px-4 pt-3.5 pb-2 flex items-baseline gap-2">
        <span className="text-[15px] font-bold flex-1">Budgets im {today.toLocaleDateString('de-AT', { month: 'long' })}</span>
        <span className="text-[13px] text-ink-muted num">{euro(spent)} ausgegeben · Plan {euro(planned)}</span>
      </div>
      {shown.map(({ b, spent: sp, avg }) => {
        const rest = b.budgetedAmount - sp;
        const pct = Math.min(1, sp / Math.max(1, b.budgetedAmount));
        const over = rest < 0;
        return (
          <button key={b.id} type="button" onClick={onOpen ? () => onOpen(b) : undefined} disabled={!onOpen}
            className="w-full text-left px-4 py-2.5 border-t border-white/[.08] flex flex-col gap-1.5 disabled:cursor-default">
            <div className="flex items-baseline gap-2">
              <span className="text-[15px] font-semibold flex-1 truncate">{b.name}</span>
              <span className={`text-[14px] font-semibold num ${over ? 'text-firma-light' : ''}`}>
                {over ? `${euro(-rest)} drüber` : `noch ${euro(rest)}`}
              </span>
            </div>
            <div className="h-[7px] rounded-full bg-white/[.10] overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)} aria-label={`${b.name}: ${Math.round(pct * 100)} % verbraucht`}>
              <div className="h-full rounded-full" style={{ width: `${pct * 100}%`, background: over ? '#F6CF7A' : RING_COLOR[b.ring || 'muss'] }} />
            </div>
            <div className="text-xs text-ink-muted num flex gap-2 flex-wrap">
              <span>{euro(sp)} von {euro(b.budgetedAmount)}</span>
              {!over && rest > 0 && <span>· ≈ {euro(rest / daysLeft)} pro Tag</span>}
              {avg !== null && <span>· Ø zuletzt {euro(avg)}</span>}
            </div>
          </button>
        );
      })}
      {compact && budgets.length > 4 && (
        <button type="button" onClick={() => setAll(!all)} className="w-full text-[14px] text-link font-semibold py-3 border-t border-white/[.08]">
          {all ? 'Weniger zeigen' : `Alle ${budgets.length} Budgets`}
        </button>
      )}
    </Card>
  );
};
