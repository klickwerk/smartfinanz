import { useEffect, useMemo, useState } from 'react';
import { reviewCounts } from '../app/review';
import { useFinance } from '../app/FinanceContext';
import { MemberChips } from '../app/Shell';
import { monthKey, monthSummary, ringSummary } from '../core/forecast';
import { potOverview } from '../core/toepfe';
import { Card, Divider, Dot, RING_COLOR, RING_LABEL, ScreenTitle } from '../ui/Glass';
import { RingStack } from '../ui/RingStack';
import { IconChevronLeft, IconChevronRight } from '../ui/icons';
import { euro } from '../ui/format';
import type { Budget, Transaction } from '../types';
import { BudgetOverview } from './BudgetOverview';
import { BudgetDetail } from './BudgetDetail';
import { BudgetSheet } from './Ringe';
import { AreaSummary, PotRow, Umschichten } from './Fixkosten';
import { DebtsCard } from './DebtsCard';
import { PersonenCard } from './Personen';
import { ItemRow } from './Heute';

/** Monat: Wo steht der Plan? Ringe oben, Budgets, alle Posten, Schulden und die festen Kosten pro Monat. */
export const Monat = ({ onEdit }: { onEdit: (t: Transaction) => void }) => {
  const f = useFinance();
  const [offset, setOffset] = useState(0);
  const [detail, setDetail] = useState<Budget | null>(null);
  const [sheet, setSheet] = useState<Budget | 'new' | null>(null);
  const [shift, setShift] = useState(false);
  const [showFix, setShowFix] = useState(false);
  const [toReview, setToReview] = useState<number | null>(null);
  useEffect(() => { reviewCounts().then((c) => setToReview(c.total)).catch(() => setToReview(null)); }, []);
  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const key = monthKey(month);
  const m = monthSummary(f.forecastInput, key);
  const rings = ringSummary(f.forecastInput, key);
  const items = m.items.filter((i) => !i.source.isBudgetTransaction);
  const paid = rings.reduce((s, r) => s + r.paid, 0);
  const planned = rings.reduce((s, r) => s + r.planned, 0);
  const firma = useMemo(() => new Set(f.people.people.filter((p) => p.kind === 'firma').map((p) => p.id)), [f.people.people]);
  const privat = useMemo(() => potOverview(f.tx.transactions, f.budgets, { today: new Date(), firmaPersonIds: firma })[0], [f.tx.transactions, f.budgets, firma]);
  const fixPots = privat.pots.filter((p) => !p.budget);

  return (
    <div className="flex flex-col gap-3">
      <ScreenTitle eyebrow={`${f.householdName} · Wo steht der Plan?`} title="Monat" />
      <MemberChips />
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Vormonat" onClick={() => setOffset(offset - 1)} className="glass w-11 h-11 rounded-full flex items-center justify-center"><IconChevronLeft /></button>
        <div className="text-center">
          <div className="text-[22px] font-extrabold tracking-[-.02em]">{month.toLocaleDateString('de-AT', { month: 'long', year: month.getFullYear() !== now.getFullYear() ? 'numeric' : undefined })}</div>
          {offset !== 0 && <button type="button" onClick={() => setOffset(0)} className="text-[13px] text-link font-semibold">zurück zu heute</button>}
        </div>
        <button type="button" aria-label="Nächster Monat" onClick={() => setOffset(offset + 1)} className="glass w-11 h-11 rounded-full flex items-center justify-center"><IconChevronRight size={18} /></button>
      </div>

      <div className="grid gap-3 desk:grid-cols-[320px_1fr] desk:items-start">
        <Card className="p-5 flex flex-col items-center gap-3">
          <RingStack size={180} stroke={16} label={`Ringe ${key}`} values={rings.map((r) => ({ ring: r.ring, progress: r.progress }))}
            center={<><div className="text-[24px] font-extrabold num">{Math.round((paid / Math.max(1, planned)) * 100)} %</div><div className="text-xs text-ink-muted">bezahlt</div></>} />
          <div className="w-full flex flex-col gap-1.5">
            {rings.map((r) => (
              <div key={r.ring} className="flex items-center gap-2 text-[14px]">
                <Dot color={RING_COLOR[r.ring]} size={9} />
                <span className="font-semibold flex-1">{RING_LABEL[r.ring]}</span>
                <span className="num text-ink-muted">{euro(r.paid)} von {euro(r.planned)}</span>
              </div>
            ))}
          </div>
          <div className="text-[13px] text-ink-muted text-center leading-relaxed">Innen Muss (zahlt ihr immer), Mitte Kann (verschiebbar), außen Firma. Voll heißt: für diesen Monat erledigt.</div>
        </Card>

        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-3 gap-2">
            <Card className="rounded-[18px] px-3 py-2.5"><div className="text-xs font-bold text-plus">Rein</div><div className="text-[19px] font-extrabold num">{euro(m.income)}</div></Card>
            <Card className="rounded-[18px] px-3 py-2.5"><div className="text-xs font-bold text-ink-muted">Raus</div><div className="text-[19px] font-extrabold num">{euro(m.expense)}</div></Card>
            <Card className="rounded-[18px] px-3 py-2.5"><div className="text-xs font-bold text-ink-muted">Übrig</div><div className={`text-[19px] font-extrabold num ${m.rest >= 0 ? 'text-plus' : 'text-firma-light'}`}>{m.rest < 0 ? '−' : ''}{euro(m.rest)}</div></Card>
          </div>

          <a href="#/pruefen" className="glass rounded-[18px] min-h-[52px] px-4 flex items-center gap-3">
            <span className="flex-1">
              <span className="block text-[15px] font-semibold">Buchungen prüfen</span>
              <span className="block text-[13px] text-ink-muted">{toReview === null ? 'Monat für Monat durchsehen' : toReview === 0 ? 'Alles geprüft' : `${toReview.toLocaleString('de-AT')} noch offen, seit 2021`}</span>
            </span>
            <IconChevronRight className="text-ink-faint" />
          </a>

          {offset === 0 && <BudgetOverview onOpen={setDetail} />}
          <div className="flex gap-2">
            <button type="button" onClick={() => setSheet('new')} className="glass rounded-[18px] min-h-[46px] px-4 font-semibold text-[15px] flex-1">+ Budget</button>
            <button type="button" onClick={() => setShift(true)} className="glass rounded-[18px] min-h-[46px] px-4 font-semibold text-[15px] flex-1">Budgets umschichten</button>
          </div>

          {items.length > 0 && (
            <Card className="overflow-hidden">
              <div className="px-4 pt-3.5 pb-1 text-[16px] font-bold">Alle Posten <span className="text-ink-muted font-semibold">({items.length}{m.canWaitCount > 0 ? ` · ${m.canWaitCount} können warten` : ''})</span></div>
              {items.map((item, i) => (
                <div key={item.id}>
                  {i > 0 && <Divider inset={62} />}
                  <ItemRow item={item} onOpen={onEdit} onToggle={f.toggleDone} />
                </div>
              ))}
            </Card>
          )}

          <PersonenCard monthKey={key} />

          <DebtsCard />

          <Card className="overflow-hidden">
            <button type="button" onClick={() => setShowFix(!showFix)} aria-expanded={showFix} className="w-full flex items-center gap-2 px-4 py-3.5 text-left">
              <span className="flex-1">
                <span className="block text-[16px] font-bold">Feste Kosten pro Monat (Privat)</span>
                <span className="block text-[13px] text-ink-muted num">{euro(privat.expensePerMonth)} im Schnitt, davon {euro(privat.reservePerMonth)} für Quartals- und Jahreszahlungen zurücklegen</span>
              </span>
              <IconChevronRight className={`text-ink-faint transition-transform ${showFix ? 'rotate-90' : ''}`} />
            </button>
            {showFix && (
              <>
                <div className="px-3 pb-3"><AreaSummary a={privat} /></div>
                {fixPots.map((p) => <PotRow key={p.key} pot={p} max={fixPots[0]?.perMonth || 1} onOpen={onEdit} onBudget={setDetail} />)}
              </>
            )}
          </Card>
        </div>
      </div>

      {sheet && <BudgetSheet budget={sheet} onClose={() => setSheet(null)} />}
      <BudgetDetail budget={detail} onClose={() => setDetail(null)} onEdit={(b) => { setDetail(null); setSheet(b); }} />
      <Umschichten open={shift} onClose={() => setShift(false)} />
    </div>
  );
};
