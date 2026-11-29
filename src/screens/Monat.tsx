import { useEffect, useState } from 'react';
import { reviewCounts } from '../app/review';
import { useFinance } from '../app/FinanceContext';
import { MemberChips } from '../app/Shell';
import { monthKey, monthSummary } from '../core/forecast';
import { Card, ScreenTitle, Segmented } from '../ui/Glass';
import { IconChevronLeft, IconChevronRight } from '../ui/icons';
import { euro } from '../ui/format';
import type { Budget, Transaction } from '../types';
import { BudgetDetail } from './BudgetDetail';
import { BudgetSheet } from './Ringe';
import { Umschichten } from './Fixkosten';
import { DebtsCard } from './DebtsCard';
import { PersonenCard } from './Personen';
import { MonatBoard } from './MonatBoard';
import { FixkostenTab } from './FixkostenTab';
import { BudgetsTab } from './BudgetsTab';
import { supabase } from '../lib/supabaseClient';

type Tab = 'uebersicht' | 'fix' | 'budgets';
const readTab = (): Tab => { try { const t = localStorage.getItem('fb-monat-tab'); return t === 'fix' || t === 'budgets' ? t : 'uebersicht'; } catch { return 'uebersicht'; } };

/** Monat: Übersicht (Zahlungen als Board), Fixkosten (fix, Muss/Kann) und Budgets (flexibel) getrennt. */
export const Monat = ({ onEdit }: { onEdit: (t: Transaction) => void }) => {
  const f = useFinance();
  const [offset, setOffset] = useState(0);
  const [detail, setDetail] = useState<Budget | null>(null);
  const [sheet, setSheet] = useState<Budget | 'new' | null>(null);
  const [shift, setShift] = useState(false);
  const [tab, setTabState] = useState<Tab>(readTab);
  const setTab = (t: Tab) => { setTabState(t); try { localStorage.setItem('fb-monat-tab', t); } catch { /* egal */ } };
  const [toReview, setToReview] = useState<number | null>(null);
  useEffect(() => { reviewCounts().then((c) => setToReview(c.total)).catch(() => setToReview(null)); }, []);
  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const key = monthKey(month);
  const m = monthSummary(f.forecastInput, key);
  const items = m.items.filter((i) => !i.source.isBudgetTransaction);
  const budgetFree = f.budgets.filter((b) => b.isActive).reduce((s, b) => s + Math.max(0, b.budgetedAmount - Math.abs(b.spentAmount || 0)), 0);

  // Echte Zahlen aus der Bank (für laufende und vergangene Monate, sobald es Bankdaten gibt)
  const [actual, setActual] = useState<{ income: number; expense: number } | null>(null);
  useEffect(() => {
    setActual(null);
    if (key > monthKey(now)) return;
    const [y, mo] = key.split('-').map(Number);
    const end = new Date(y, mo, 1);
    const endIso = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-01`;
    Promise.all([
      supabase.from('bank_transactions').select('booking_date').order('booking_date').limit(1),
      supabase.from('bank_transactions').select('amount, kind_of, review_state').gte('booking_date', `${key}-01`).lt('booking_date', endIso).limit(3000),
    ]).then(([first, { data }]) => {
      const from = first.data?.[0]?.booking_date as string | undefined;
      if (!from || from.slice(0, 7) > key) return;
      const rows = (data || []).filter((r: any) => r.kind_of !== 'transfer' && r.review_state !== 'ignored');
      setActual({
        income: rows.filter((r: any) => Number(r.amount) > 0).reduce((s: number, r: any) => s + Number(r.amount), 0),
        expense: rows.filter((r: any) => Number(r.amount) < 0).reduce((s: number, r: any) => s - Number(r.amount), 0),
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const shown = actual ? { income: actual.income, expense: actual.expense, rest: actual.income - actual.expense } : { income: m.income, expense: m.expense, rest: m.rest };
  const monthLabel = month.toLocaleDateString('de-AT', { month: 'long' });

  return (
    <div className="flex flex-col gap-3">
      <ScreenTitle eyebrow={`${f.householdName} · Wo steht der Plan?`} title="Monat" />
      <Segmented label="Ansicht" value={tab} onChange={setTab}
        options={[{ value: 'uebersicht', label: 'Übersicht' }, { value: 'fix', label: 'Fixkosten' }, { value: 'budgets', label: 'Budgets' }]} />

      {tab === 'fix' && <FixkostenTab onEdit={onEdit} />}
      {tab === 'budgets' && <BudgetsTab onOpen={setDetail} onEdit={onEdit} onNew={() => setSheet('new')} onShift={() => setShift(true)} />}

      {tab === 'uebersicht' && (
        <>
          <MemberChips />
          <div className="flex items-center justify-between">
            <button type="button" aria-label="Vormonat" onClick={() => setOffset(offset - 1)} className="glass w-11 h-11 rounded-full flex items-center justify-center"><IconChevronLeft /></button>
            <div className="text-center">
              <div className="text-[22px] font-extrabold tracking-[-.02em]">{month.toLocaleDateString('de-AT', { month: 'long', year: month.getFullYear() !== now.getFullYear() ? 'numeric' : undefined })}</div>
              {offset !== 0 && <button type="button" onClick={() => setOffset(0)} className="text-[13px] text-link font-semibold">zurück zu heute</button>}
            </div>
            <button type="button" aria-label="Nächster Monat" onClick={() => setOffset(offset + 1)} className="glass w-11 h-11 rounded-full flex items-center justify-center"><IconChevronRight size={18} /></button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Card className="rounded-[18px] px-3 py-2.5"><div className="text-xs font-bold text-plus">Rein</div><div className="text-[19px] font-extrabold num">{euro(shown.income)}</div>{actual && <div className="text-[11px] text-ink-muted num">Plan {euro(m.income)}</div>}</Card>
            <Card className="rounded-[18px] px-3 py-2.5"><div className="text-xs font-bold text-ink-muted">Raus</div><div className="text-[19px] font-extrabold num">{euro(shown.expense)}</div>{actual && <div className="text-[11px] text-ink-muted num">Plan {euro(m.expense)}</div>}</Card>
            <Card className="rounded-[18px] px-3 py-2.5"><div className="text-xs font-bold text-ink-muted">Übrig</div><div className={`text-[19px] font-extrabold num ${shown.rest >= 0 ? 'text-plus' : 'text-firma-light'}`}>{shown.rest < 0 ? '−' : ''}{euro(shown.rest)}</div>{actual && <div className="text-[11px] text-ink-muted">echt, laut Bank</div>}</Card>
          </div>
          {!actual && key <= monthKey(now) && <div className="text-[12px] text-ink-muted mx-1 -mt-1">Plan-Zahlen: Für diesen Monat gibt es noch keine Bankdaten.</div>}
          {key > monthKey(now) && <div className="text-[12px] text-ink-muted mx-1 -mt-1">Vorschau laut Plan.</div>}

          <MonatBoard items={items} monthLabel={monthLabel} onEdit={onEdit} />

          <div className="grid gap-3 desk:grid-cols-2 desk:items-start">
            <div className="flex flex-col gap-3">
              {offset === 0 && (
                <button type="button" onClick={() => setTab('budgets')} className="glass rounded-[18px] min-h-[52px] px-4 flex items-center gap-3 text-left">
                  <span className="flex-1">
                    <span className="block text-[15px] font-semibold">Budgets: noch {euro(budgetFree)} frei</span>
                    <span className="block text-[13px] text-ink-muted">Was ihr diesen Monat zusätzlich ausgeben könnt</span>
                  </span>
                  <IconChevronRight className="text-ink-faint" />
                </button>
              )}
              <a href="#/pruefen" className="glass rounded-[18px] min-h-[52px] px-4 flex items-center gap-3">
                <span className="flex-1">
                  <span className="block text-[15px] font-semibold">Buchungen prüfen</span>
                  <span className="block text-[13px] text-ink-muted">{toReview === null ? 'Monat für Monat durchsehen' : toReview === 0 ? 'Alles geprüft' : `${toReview.toLocaleString('de-AT')} Buchungen seit 2021 noch nicht abgehakt`}</span>
                </span>
                <IconChevronRight className="text-ink-faint" />
              </a>
              <PersonenCard monthKey={key} />
            </div>
            <DebtsCard />
          </div>
        </>
      )}

      {sheet && <BudgetSheet budget={sheet} onClose={() => setSheet(null)} />}
      <BudgetDetail budget={detail} onClose={() => setDetail(null)} onEdit={(b) => { setDetail(null); setSheet(b); }} />
      <Umschichten open={shift} onClose={() => setShift(false)} />
    </div>
  );
};
