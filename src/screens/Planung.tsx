import { useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { MemberChips } from '../app/Shell';
import { monthKey, monthSummary } from '../services/forecast';
import { Card, Divider, ScreenTitle } from '../ui/Glass';
import { IconChevronLeft, IconChevronRight } from '../ui/icons';
import { euro } from '../ui/format';
import { ItemRow } from './Heute';
import type { Transaction } from '../types';

export const Planung = ({ onEdit }: { onEdit: (t: Transaction) => void }) => {
  const f = useFinance();
  const [offset, setOffset] = useState(0);
  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const m = monthSummary(f.forecastInput, monthKey(month));
  const items = m.items.filter((i) => !i.source.isBudgetTransaction);
  const budgets = m.items.filter((i) => i.source.isBudgetTransaction);

  return (
    <div className="flex flex-col gap-3">
      <ScreenTitle eyebrow={`${f.householdName} · Monatsplan`} title="Planung" />
      <MemberChips />
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Vormonat" onClick={() => setOffset(offset - 1)} className="glass w-11 h-11 rounded-full flex items-center justify-center"><IconChevronLeft /></button>
        <div className="text-center">
          <div className="text-[22px] font-extrabold tracking-[-.02em]">{month.toLocaleDateString('de-AT', { month: 'long', year: month.getFullYear() !== now.getFullYear() ? 'numeric' : undefined })}</div>
          <div className="text-[13px] text-ink-muted">{items.length} Posten{m.canWaitCount > 0 ? ` · ${m.canWaitCount} können warten` : ''}</div>
        </div>
        <button type="button" aria-label="Nächster Monat" onClick={() => setOffset(offset + 1)} className="glass w-11 h-11 rounded-full flex items-center justify-center"><IconChevronRight size={18} /></button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Card className="rounded-[18px] px-3 py-2.5"><div className="text-xs font-bold text-plus">Rein</div><div className="text-[19px] font-extrabold num">{euro(m.income)}</div></Card>
        <Card className="rounded-[18px] px-3 py-2.5"><div className="text-xs font-bold text-ink-muted">Raus</div><div className="text-[19px] font-extrabold num">{euro(m.expense)}</div></Card>
        <Card className="rounded-[18px] px-3 py-2.5"><div className="text-xs font-bold text-ink-muted">Übrig</div><div className={`text-[19px] font-extrabold num ${m.rest >= 0 ? 'text-plus' : ''}`}>{m.rest < 0 ? '−' : ''}{euro(m.rest)}</div></Card>
      </div>
      <Card className="overflow-hidden">
        {items.length === 0 && <div className="p-4 text-sm text-ink-muted">In diesem Monat ist noch nichts geplant.</div>}
        {items.map((item, i) => (
          <div key={item.id}>
            {i > 0 && <Divider inset={62} />}
            <ItemRow item={item} onOpen={onEdit} onToggle={f.toggleDone} />
          </div>
        ))}
      </Card>
      {budgets.length > 0 && (
        <Card className="overflow-hidden">
          <div className="px-4 pt-3 pb-1 text-[13px] font-semibold text-ink-muted">Budgets in diesem Monat</div>
          {budgets.map((b) => (
            <div key={b.id} className="flex justify-between px-4 py-2.5 border-t border-white/[.08] text-[15px]">
              <span>{b.title.replace(/^Budget:\s*/, '')}</span><span className="font-semibold num">−{euro(b.amount)}</span>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
};
