import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useFinance } from '../app/FinanceContext';
import { monthKey } from '../core/forecast';
import { earlyWarnings, yearOutlook } from '../core/outlook';
import { recurringCandidates, type RecurringCandidate } from '../core/suggest';
import { priceChanges, type Deviation } from '../core/deviations';
import { canonicalCategory } from '../core/categories';
import { Card, ScreenTitle, Segmented } from '../ui/Glass';
import { euro } from '../ui/format';
import { showToast } from '../ui/toast';
import type { Budget, Transaction } from '../types';
import { BudgetsTab } from './BudgetsTab';
import { BudgetDetail } from './BudgetDetail';
import { BudgetSheet } from './Ringe';
import { Umschichten } from './Fixkosten';
import { Ziele } from './Ziele';
import { Ruecklagen } from './Ruecklagen';
import { PersonenCard } from './Personen';
import { DebtsCard } from './DebtsCard';
import { Vorwarnungen } from './Forecast';

type Tab = 'budgets' | 'ruecklagen' | 'personen';

/** Vorschläge zum Übernehmen: Vorwarnungen, neu erkannte Posten, geänderte Beträge. */
const Vorschlaege = () => {
  const f = useFinance();
  const today = new Date();
  const [cands, setCands] = useState<RecurringCandidate[]>([]);
  const [prices, setPrices] = useState<Deviation[]>([]);
  const [gone, setGone] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('fb-dismissed-suggestions') || '[]'); } catch { return []; } });
  const dismiss = (k: string) => { const n = [...gone, k]; setGone(n); try { localStorage.setItem('fb-dismissed-suggestions', JSON.stringify(n)); } catch { /* egal */ } };
  const plans = useMemo(() => f.tx.allTransactions.filter((t) => !t.generatedFrom && !t.isBudgetTransaction), [f.tx.allTransactions]);

  useEffect(() => {
    supabase.from('bank_transactions').select('booking_date, amount, counterparty, category, matched_id, kind_of, budget_id, review_state')
      .gte('booking_date', new Date(Date.now() - 100 * 86400000).toISOString().slice(0, 10)).limit(3000)
      .then(({ data }) => {
        const rows = (data || []).filter((r: any) => r.review_state !== 'ignored');
        setCands(recurringCandidates(rows.map((r: any) => ({ date: r.booking_date, amount: Number(r.amount), counterparty: r.counterparty, category: r.category, matchedId: r.matched_id, kindOf: r.kind_of, budgetId: r.budget_id })), plans.map((p) => p.title)).slice(0, 5));
        const recurring = plans.filter((t) => t.recurrence && t.recurrence !== 'none' && t.type === 'expense')
          .map((t) => ({ id: t.id, title: t.title, amount: t.amount, area: (t.ring === 'firma' ? 'firma' : 'privat') as 'firma' | 'privat' }));
        setPrices(priceChanges(recurring, rows.filter((r: any) => r.matched_id).map((r: any) => ({ matchedId: r.matched_id, amount: Number(r.amount), date: r.booking_date }))).slice(0, 5));
      });
  }, [plans.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const year = useMemo(() => yearOutlook({ today, transactions: f.tx.allTransactions, isDone: f.forecastInput.isDone, budgets: f.budgets, konto: f.forecastInput.balances.konto }),
    [f.tx.allTransactions, f.forecastInput.isDone, f.budgets, f.forecastInput.balances.konto]); // eslint-disable-line react-hooks/exhaustive-deps
  const warnings = earlyWarnings(year, today).filter((w) => !f.projects.some((p) => p.title.includes(new Date(`${w.key}-01T00:00:00`).toLocaleDateString('de-AT', { month: 'long' }))));

  const addPost = async (c: RecurringCandidate) => {
    const last = new Date(`${c.lastDate}T00:00:00`);
    const next = new Date(last.getFullYear(), last.getMonth() + 1, last.getDate());
    const payload: Omit<Transaction, 'id'> = {
      title: c.name, amount: c.amount, type: c.income ? 'income' : 'expense', currency: 'EUR', status: 'pending',
      category: canonicalCategory(c.category, { group: c.income ? 'einnahme' : 'ausgabe', area: 'privat' }),
      date: next.toISOString().slice(0, 10), recurrence: 'monthly', ring: c.income ? null : 'muss', kind: c.estimated ? 'schwankt' : 'fix',
      familyId: f.family.householdFamily?.id || null, tags: ['erkannt'], certainty: c.income ? 'wahrscheinlich' : null,
    };
    await f.tx.handleAddTransaction(payload);
    dismiss(`c:${c.name}`);
    showToast(`${c.name} als Posten angelegt`);
  };
  const adjust = async (d: Deviation) => {
    const t = plans.find((p) => `p:${p.id}` === d.key);
    if (!t) return;
    const { id, ...rest } = t;
    await f.tx.handleUpdateTransaction(id, { ...rest, amount: d.now });
    dismiss(d.key);
    showToast(`${t.title}: Betrag auf ${euro(d.now)} angepasst`);
  };

  const c = cands.filter((x) => !gone.includes(`c:${x.name}`));
  const p = prices.filter((x) => !gone.includes(x.key));
  if (!warnings.length && !c.length && !p.length) return null;
  return (
    <div className="flex flex-col gap-3">
      {warnings.length > 0 && <Vorwarnungen warnings={warnings} />}
      {(c.length > 0 || p.length > 0) && (
        <Card className="overflow-hidden">
          <div className="px-4 pt-3.5 pb-1 text-[16px] font-bold">Vorschläge zum Übernehmen</div>
          {c.map((x) => (
            <div key={x.name} className="px-4 py-2.5 border-t border-white/[.08] flex items-center gap-2">
              <span className="flex-1 min-w-0 text-[14px]"><b>Neu erkannt:</b> {x.name}, {x.estimated ? 'ca. ' : ''}{euro(x.amount)} monatlich ({x.months} Monate). Als Posten anlegen?</span>
              <button type="button" onClick={() => addPost(x)} className="min-h-[36px] px-3 rounded-full bg-white/90 text-black font-bold text-[13px]">Anlegen</button>
              <button type="button" onClick={() => dismiss(`c:${x.name}`)} className="min-h-[36px] px-1 text-ink-muted text-[13px]">Nein</button>
            </div>
          ))}
          {p.map((d) => (
            <div key={d.key} className="px-4 py-2.5 border-t border-white/[.08] flex items-center gap-2">
              <span className="flex-1 min-w-0 text-[14px]"><b>{d.title}</b> war {euro(d.now)} statt {euro(d.usual)}. Betrag anpassen?</span>
              <button type="button" onClick={() => adjust(d)} className="min-h-[36px] px-3 rounded-full bg-white/90 text-black font-bold text-[13px]">Anpassen</button>
              <button type="button" onClick={() => dismiss(d.key)} className="min-h-[36px] px-1 text-ink-muted text-[13px]">Nein</button>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
};

/** Planung: Was nehme ich mir vor? Budgets, Rücklagen mit Zweck, Vorschläge, Personen und Schulden. */
export const Planung = () => {
  const f = useFinance();
  const [tab, setTabState] = useState<Tab>(() => { try { const t = localStorage.getItem('fb-planung-tab'); return t === 'ruecklagen' || t === 'personen' ? t : 'budgets'; } catch { return 'budgets'; } });
  const setTab = (t: Tab) => { setTabState(t); try { localStorage.setItem('fb-planung-tab', t); } catch { /* egal */ } };
  const [detail, setDetail] = useState<Budget | null>(null);
  const [sheet, setSheet] = useState<Budget | 'new' | null>(null);
  const [shift, setShift] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <ScreenTitle eyebrow={`${f.householdName} · Was nehme ich mir vor?`} title="Planung" />
      <Vorschlaege />
      <Segmented label="Ansicht" value={tab} onChange={setTab} options={[{ value: 'budgets', label: 'Budgets' }, { value: 'ruecklagen', label: 'Rücklagen' }, { value: 'personen', label: 'Personen & Schulden' }]} />
      {tab === 'budgets' && <BudgetsTab onOpen={setDetail} onNew={() => setSheet('new')} onShift={() => setShift(true)} />}
      {tab === 'ruecklagen' && (
        <>
          <Ziele embedded />
          <h2 className="eyebrow text-ink-muted mx-1 text-xs mt-2">Zweck-Rücklagen für Quartals- und Jahreszahlungen</h2>
          <Ruecklagen />
        </>
      )}
      {tab === 'personen' && (
        <>
          <PersonenCard monthKey={monthKey(new Date())} />
          <DebtsCard />
        </>
      )}
      <a href="#/zukunft" className="text-[14px] text-link font-semibold mx-1 min-h-[44px] flex items-center">Jahre im Rückblick und Szenarien →</a>
      {sheet && <BudgetSheet budget={sheet} onClose={() => setSheet(null)} />}
      <BudgetDetail budget={detail} onClose={() => setDetail(null)} onEdit={(b) => { setDetail(null); setSheet(b); }} />
      <Umschichten open={shift} onClose={() => setShift(false)} />
    </div>
  );
};
