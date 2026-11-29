import { useMemo, useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { monthKey } from '../core/forecast';
import { nextDue } from '../core/toepfe';
import { Card, RING_COLOR } from '../ui/Glass';
import { IconChevronRight } from '../ui/icons';
import { dayNum, euro, monthShort } from '../ui/format';
import type { Budget, Transaction } from '../types';

const avg3 = (actuals: Map<string, number> | undefined) => {
  const d = new Date();
  const vals = [1, 2, 3].map((n) => actuals?.get(monthKey(new Date(d.getFullYear(), d.getMonth() - n, 1)))).filter((v): v is number => v !== undefined);
  return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
};

/** Monat → Budgets: Wie viel dürfen wir noch ausgeben? Flexibel, nach Person gruppiert, dazu schwankende Jahresposten. */
export const BudgetsTab = ({ onOpen, onEdit, onNew, onShift }: { onOpen: (b: Budget) => void; onEdit: (t: Transaction) => void; onNew: () => void; onShift: () => void }) => {
  const f = useFinance();
  const today = new Date();
  const daysLeft = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate() - today.getDate() + 1;
  const [closed, setClosed] = useState<string[]>([]);
  const rows = useMemo(() => f.budgets.filter((b) => b.isActive).map((b) => {
    const spent = Math.abs(b.spentAmount || 0);
    return { b, spent, rest: b.budgetedAmount - spent, avg: avg3(f.bank.budgetActuals.get(b.id)) };
  }), [f.budgets, f.bank.budgetActuals]);
  const free = rows.reduce((s, r) => s + Math.max(0, r.rest), 0);
  const over = rows.reduce((s, r) => s + Math.max(0, -r.rest), 0);
  const planned = rows.reduce((s, r) => s + r.b.budgetedAmount, 0);
  const spent = rows.reduce((s, r) => s + r.spent, 0);

  const groups = useMemo(() => {
    const m = new Map<string, typeof rows>();
    for (const r of rows) {
      const k = r.b.personId || '';
      m.set(k, [...(m.get(k) || []), r]);
    }
    return [...m.entries()].map(([k, rs]) => ({
      key: k, name: k ? f.people.people.find((p) => p.id === k)?.name || 'Person' : 'Haushalt allgemein',
      rows: rs.sort((a, b) => b.b.budgetedAmount - a.b.budgetedAmount),
      planned: rs.reduce((s, r) => s + r.b.budgetedAmount, 0), spent: rs.reduce((s, r) => s + r.spent, 0),
    })).sort((a, b) => (a.key === '' ? -1 : b.key === '' ? 1 : b.planned - a.planned));
  }, [rows, f.people.people]);

  const yearly = useMemo(() => f.tx.allTransactions
    .filter((t) => !t.generatedFrom && !t.isBudgetTransaction && t.type === 'expense' && t.kind === 'schwankt' && t.date)
    .map((t) => ({ t, next: nextDue(t.date!, (t.recurrence || 'none') as 'monthly' | 'quarterly' | 'yearly' | 'none', today) }))
    .filter((x) => x.next)
    .sort((a, b) => a.next!.localeCompare(b.next!)), [f.tx.allTransactions]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="flex flex-col gap-3">
      <Card className="rounded-[26px] p-5 flex flex-col gap-2">
        <div className="text-sm font-semibold text-ink-muted">Diesen Monat noch frei</div>
        <div className="text-[40px] font-extrabold tracking-[-.04em] leading-none num">{euro(free)}</div>
        <div className="text-[14px] text-ink-muted num">
          ≈ {euro(free / daysLeft)} pro Tag für {daysLeft} {daysLeft === 1 ? 'Tag' : 'Tage'}
          {over > 0 && <> · <span className="text-firma-light">{euro(over)} drüber in anderen Budgets</span></>}
        </div>
        <div className="h-[7px] rounded-full bg-white/[.10] overflow-hidden mt-1"><div className="h-full rounded-full bg-[#6EE7C8]" style={{ width: `${Math.min(100, (spent / Math.max(1, planned)) * 100)}%` }} /></div>
        <div className="text-[12px] text-ink-muted num">{euro(spent)} von {euro(planned)} ausgegeben. Budgets sind flexibel: Das ist, was ihr zusätzlich zu den Fixkosten ausgeben könnt.</div>
      </Card>

      <div className="grid gap-3 desk:grid-cols-2 desk:items-start">
        {groups.map((g) => {
          const open = !closed.includes(g.key);
          return (
            <Card key={g.key || 'haushalt'} className="overflow-hidden">
              <button type="button" onClick={() => setClosed(open ? [...closed, g.key] : closed.filter((k) => k !== g.key))} aria-expanded={open}
                className="w-full flex items-center gap-2 px-4 py-3.5 text-left">
                <span className="text-[16px] font-bold flex-1">{g.name}</span>
                <span className="text-[13px] text-ink-muted num">{euro(g.spent)} / {euro(g.planned)}</span>
                <IconChevronRight className={`text-ink-faint transition-transform ${open ? 'rotate-90' : ''}`} />
              </button>
              {open && g.rows.map(({ b, spent: sp, rest, avg }) => {
                const pct = Math.min(1, sp / Math.max(1, b.budgetedAmount));
                return (
                  <button key={b.id} type="button" onClick={() => onOpen(b)} className="w-full text-left px-4 py-2.5 border-t border-white/[.08] flex flex-col gap-1.5">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[15px] font-semibold flex-1 truncate">{b.name}</span>
                      <span className={`text-[14px] font-semibold num ${rest < 0 ? 'text-firma-light' : ''}`}>{rest < 0 ? `${euro(-rest)} drüber` : `noch ${euro(rest)}`}</span>
                    </div>
                    <div className="h-[6px] rounded-full bg-white/[.10] overflow-hidden"><div className="h-full rounded-full" style={{ width: `${pct * 100}%`, background: rest < 0 ? '#F6CF7A' : RING_COLOR[b.ring || 'muss'] }} /></div>
                    <div className="text-xs text-ink-muted num">{euro(sp)} von {euro(b.budgetedAmount)}{avg !== null && ` · Ø zuletzt ${euro(avg)}`}</div>
                  </button>
                );
              })}
            </Card>
          );
        })}
      </div>

      {yearly.length > 0 && (
        <Card className="overflow-hidden">
          <div className="px-4 pt-3.5 pb-1">
            <div className="text-[15px] font-bold">Übers Jahr</div>
            <div className="text-[13px] text-ink-muted">Schwankende Ausgaben, die nicht jeden Monat kommen, z. B. Geschenke.</div>
          </div>
          {yearly.map(({ t, next }) => (
            <button key={t.id} type="button" onClick={() => onEdit(t)} className="w-full flex items-center gap-3 px-4 py-2.5 text-left border-t border-white/[.08] min-h-[48px]">
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold truncate">{t.title}</span>
                <span className="block text-xs text-ink-muted">{t.recurrence === 'yearly' ? 'jährlich' : t.recurrence === 'quarterly' ? 'vierteljährlich' : 'einmalig'} · nächstes Mal {dayNum(next!)}. {monthShort(next!)}</span>
              </span>
              <span className="text-[15px] font-semibold num">{euro(Math.abs(t.amount))}</span>
            </button>
          ))}
        </Card>
      )}

      <div className="flex gap-2">
        <button type="button" onClick={onNew} className="glass rounded-[18px] min-h-[46px] px-4 font-semibold text-[15px] flex-1">+ Budget</button>
        <button type="button" onClick={onShift} className="glass rounded-[18px] min-h-[46px] px-4 font-semibold text-[15px] flex-1">Umschichten</button>
      </div>
      <div className="text-[12px] text-ink-muted mx-1">Ein Posten soll hier statt bei den Fixkosten stehen? Antippen und bei „Betrag“ auf „schwankt“ stellen.</div>
    </div>
  );
};
