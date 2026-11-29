import { useMemo, useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { potOverview, type AreaOverview, type Pot, type PotItem, type Rhythm } from '../core/toepfe';
import { Card, FieldLabel, Pill, PrimaryButton, ScreenTitle, Sheet } from '../ui/Glass';
import { IconChevronRight } from '../ui/icons';
import { dayNum, euro, monthShort, parseEuro } from '../ui/format';
import type { Budget, Transaction } from '../types';
import { BudgetDetail } from './BudgetDetail';
import { DebtsCard } from './DebtsCard';

const RHYTHM: Record<Rhythm, string> = { monthly: 'monatlich', quarterly: 'quartalsweise', yearly: 'jährlich', none: 'einmalig' };
const AREA_LABEL = { privat: 'Privat', firma: 'Firma (Klickwerk)' };
const eur = (n: number) => euro(Math.round(n));

export const ItemLine = ({ i, onOpen }: { i: PotItem; onOpen: (t: Transaction) => void }) => (
  <button type="button" onClick={() => onOpen(i.source)} className="w-full flex items-center gap-3 px-4 py-2 text-left border-t border-white/[.06] min-h-[48px]">
    <div className="flex-1 min-w-0">
      <div className="text-[14px] font-semibold truncate">{i.title}</div>
      <div className="text-xs text-ink-muted">{euro(i.amount)} {RHYTHM[i.rhythm]}{i.next ? ` · nächste ${dayNum(i.next)}. ${monthShort(i.next)}` : ''}</div>
    </div>
    <div className="text-[14px] num text-ink-soft">{eur(i.perMonth)}/M</div>
  </button>
);

export const PotRow = ({ pot, max, onOpen, onBudget }: { pot: Pot; max: number; onOpen: (t: Transaction) => void; onBudget: (b: Budget) => void }) => {
  const [open, setOpen] = useState(false);
  const rhythms = [...new Set(pot.items.map((i) => i.rhythm))];
  const spent = pot.budget ? Math.abs(pot.budget.spentAmount || 0) : 0;
  return (
    <div className="border-t border-white/[.08] first:border-t-0">
      <button type="button" onClick={() => (pot.budget ? onBudget(pot.budget) : setOpen(!open))} aria-expanded={pot.budget ? undefined : open}
        className="w-full text-left px-4 py-3 flex flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <span className="text-[15px] font-semibold flex-1 truncate">{pot.name}</span>
          <span className="text-[15px] font-bold num">{eur(pot.perMonth)}</span>
          <IconChevronRight className={`text-ink-faint transition-transform ${open ? 'rotate-90' : ''}`} />
        </div>
        <div className="h-[6px] rounded-full bg-white/[.08] overflow-hidden">
          <div className="h-full rounded-full bg-white/50" style={{ width: `${Math.max(2, (pot.perMonth / Math.max(1, max)) * 100)}%` }} />
        </div>
        <div className="text-xs text-ink-muted flex gap-x-2 flex-wrap">
          {pot.budget
            ? <><span>Budget · monatlich</span><span className={spent > pot.budget.budgetedAmount ? 'text-firma-light' : ''}>· diesen Monat {euro(spent)} ausgegeben</span></>
            : <><span>{pot.items.length} {pot.items.length === 1 ? 'Posten' : 'Posten'}</span><span>· {rhythms.map((r) => RHYTHM[r]).join(', ')}</span></>}
        </div>
      </button>
      {open && pot.items.map((i) => <ItemLine key={i.id} i={i} onOpen={onOpen} />)}
    </div>
  );
};

export const AreaSummary = ({ a }: { a: AreaOverview }) => {
  const rest = a.incomePerMonth - a.expensePerMonth;
  return (
    <Card className="p-4 flex flex-col gap-2">
      <div className="text-[14px] font-bold text-ink-muted">{AREA_LABEL[a.area]}</div>
      <div className="grid grid-cols-3 gap-2">
        <div><div className="text-xs font-bold text-plus">Rein</div><div className="text-[18px] font-extrabold num">{eur(a.incomePerMonth)}</div></div>
        <div><div className="text-xs font-bold text-ink-muted">Raus</div><div className="text-[18px] font-extrabold num">{eur(a.expensePerMonth)}</div></div>
        <div><div className="text-xs font-bold text-ink-muted">Übrig</div><div className={`text-[18px] font-extrabold num ${rest >= 0 ? 'text-plus' : 'text-firma-light'}`}>{rest < 0 ? '−' : ''}{eur(Math.abs(rest))}</div></div>
      </div>
      {a.reservePerMonth > 0 && (
        <div className="text-[13px] text-ink-muted leading-snug">Davon <span className="text-ink font-semibold num">{eur(a.reservePerMonth)}</span> pro Monat zurücklegen für Zahlungen, die nicht jeden Monat kommen.</div>
      )}
    </Card>
  );
};

/** Umschichten: dauerhaft Geld von einem Budget in ein anderes verschieben. */
export const Umschichten = ({ open, onClose }: { open: boolean; onClose: () => void }) => {
  const f = useFinance();
  const budgets = f.budgets.filter((b) => b.isActive);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const a = parseEuro(amount);
  const src = budgets.find((b) => b.id === (from || budgets[0]?.id));
  const dst = budgets.find((b) => b.id === (to || budgets[1]?.id));
  const valid = src && dst && src.id !== dst.id && a > 0 && a <= src.budgetedAmount;
  const save = async () => {
    if (!valid) return;
    const { id: _s, ...s } = src!;
    const { id: _d, ...d } = dst!;
    await f.handleEditBudget(src!.id, { ...s, budgetedAmount: Math.round((src!.budgetedAmount - a) * 100) / 100 });
    await f.handleEditBudget(dst!.id, { ...d, budgetedAmount: Math.round((dst!.budgetedAmount + a) * 100) / 100 });
    setAmount('');
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Umschichten"
      actions={<button type="button" disabled={!valid} onClick={save} className="text-link font-bold text-[16px] min-h-[44px] disabled:opacity-40">Sichern</button>}>
      <label><FieldLabel>Weniger für</FieldLabel>
        <select className="field" value={src?.id || ''} onChange={(e) => setFrom(e.target.value)}>
          {budgets.map((b) => <option key={b.id} value={b.id}>{b.name} ({euro(b.budgetedAmount)})</option>)}
        </select></label>
      <label><FieldLabel>Mehr für</FieldLabel>
        <select className="field" value={dst?.id || ''} onChange={(e) => setTo(e.target.value)}>
          {budgets.map((b) => <option key={b.id} value={b.id}>{b.name} ({euro(b.budgetedAmount)})</option>)}
        </select></label>
      <label><FieldLabel>Betrag pro Monat</FieldLabel>
        <input className="field num" inputMode="decimal" placeholder="z. B. 50" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
      {valid && <Pill className="self-start">{src!.name}: {euro(src!.budgetedAmount - a)} · {dst!.name}: {euro(dst!.budgetedAmount + a)}</Pill>}
      <div className="text-[13px] text-ink-muted mx-1">Die Summe aller Budgets bleibt gleich. Die Änderung gilt ab sofort für jeden Monat.</div>
    </Sheet>
  );
};
