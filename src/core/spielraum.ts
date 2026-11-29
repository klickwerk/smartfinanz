/**
 * Spielraum – "Was können wir uns leisten?"
 *
 * Rechnet den Kontostand Tag für Tag 12 Monate vorwärts: alle offenen geplanten Einnahmen und Ausgaben
 * (SVS, Versicherungen, Steuer-Rücklage …) und die Budgets (laufender Monat: nur der Rest, danach voll).
 * Frei ist, was im engsten Moment übrig bleibt: so viel kann heute ausgegeben werden,
 * ohne dass das Konto bis zum Horizont unter null fällt.
 */
import type { ForecastInput } from './forecast.ts';
import { isoDay, monthKey, toItem } from './forecast.ts';

export interface SpielraumMonth {
  key: string; // YYYY-MM
  income: number;
  expense: number; // inkl. Budgets
  budgets: number;
  end: number; // Kontostand am Monatsende (Prognose)
}

export interface Spielraum {
  start: number; // Kontostand heute
  free: number; // heute ausgebbar, ohne bis zum Horizont ins Minus zu kommen
  lowest: { date: string; balance: number }; // engster Moment
  months: SpielraumMonth[];
  horizon: string;
}

const parseDay = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00`);

export function spielraum(input: ForecastInput, monthsAhead = 12): Spielraum | null {
  if (input.balances.konto === null) return null;
  const today = new Date(input.today.getFullYear(), input.today.getMonth(), input.today.getDate());
  const horizon = new Date(today.getFullYear(), today.getMonth() + monthsAhead + 1, 0);
  const thisMonth = monthKey(today);
  const spent = new Map(input.budgets.map((b) => [b.id, Math.abs(b.spentAmount || 0)]));

  type Ev = { date: string; amount: number; budget: boolean };
  const events: Ev[] = [];
  for (const t of input.transactions) {
    if (!t.date) continue;
    const d = parseDay(t.date);
    if (t.isBudgetTransaction) {
      const key = t.date.slice(0, 7);
      if (key < thisMonth || d > horizon) continue;
      const planned = Math.abs(Number(t.amount) || 0);
      // laufender Monat: nur was im Budget noch übrig ist, ab heute
      const amount = key === thisMonth ? Math.max(0, planned - (spent.get(t.budgetId || '') || 0)) : planned;
      if (amount > 0) events.push({ date: key === thisMonth ? isoDay(today) : t.date, amount: -amount, budget: true });
      continue;
    }
    if (d < today || d > horizon) continue;
    const item = toItem(t, input.isDone, input.today);
    if (item.done) continue;
    events.push({ date: t.date.slice(0, 10), amount: item.type === 'income' ? item.amount : -item.amount, budget: false });
  }
  // Am selben Tag zuerst Ausgaben (vorsichtig gerechnet)
  events.sort((a, b) => a.date.localeCompare(b.date) || a.amount - b.amount);

  const start = input.balances.konto;
  let balance = start;
  let lowest = { date: isoDay(today), balance: start };
  const months = new Map<string, SpielraumMonth>();
  for (let i = 0; i <= monthsAhead; i++) {
    const key = monthKey(new Date(today.getFullYear(), today.getMonth() + i, 1));
    months.set(key, { key, income: 0, expense: 0, budgets: 0, end: 0 });
  }
  for (const e of events) {
    balance += e.amount;
    const m = months.get(e.date.slice(0, 7));
    if (m) {
      if (e.amount > 0) m.income += e.amount;
      else m.expense -= e.amount;
      if (e.budget) m.budgets -= e.amount;
    }
    if (balance < lowest.balance) lowest = { date: e.date, balance };
  }
  // Monatsende-Stände
  let running = start;
  for (const m of months.values()) {
    running += m.income - m.expense;
    m.end = running;
  }
  return { start, free: lowest.balance, lowest, months: [...months.values()], horizon: isoDay(horizon) };
}

/** "Kann ich mir X leisten?" – was danach im engsten Moment übrig bleibt. */
export const afterSpending = (s: Spielraum, amount: number) => s.free - Math.abs(amount);

export interface Frei {
  free: number | null; // frei bis zum Gehalt (null ohne Kontostand)
  perDay: number | null;
  payday: { title: string; date: string; amount: number } | null;
  daysLeft: number;
  parts: { konto: number; income: number; fixed: number; budgets: number };
  later: { date: string; balance: number } | null; // engerer Moment nach dem Gehalt (12 Monate)
}

/**
 * Die eine Zahl: Kontostand + Einnahmen bis zum Gehalt − fällige Posten − anteilige Budgets bis zum Gehalt.
 * Budgets laufen tageweise: im laufenden Monat der Rest auf die restlichen Tage verteilt, danach Monatsbudget ÷ Tage.
 * Wird es in den nächsten 12 Monaten irgendwann enger als heute, steht der engste Moment in `later`.
 */
export function frei(input: ForecastInput): Frei {
  const today = new Date(input.today.getFullYear(), input.today.getMonth(), input.today.getDate());
  const horizon = new Date(today);
  horizon.setDate(horizon.getDate() + 45);
  const open = input.transactions
    .filter((t) => t.date && !t.isBudgetTransaction)
    .map((t) => toItem(t, input.isDone, input.today))
    .filter((i) => !i.done && i.date && parseDay(i.date) >= today && parseDay(i.date) <= horizon);
  const incomes = open.filter((i) => i.type === 'income');
  const largest = incomes.reduce((m, i) => Math.max(m, i.amount), 0);
  const pay = incomes.filter((i) => i.amount >= largest / 2).sort((a, b) => a.date!.localeCompare(b.date!))[0] || null;
  const end = pay ? parseDay(pay.date!) : horizon;
  const daysLeft = Math.max(1, Math.round((end.getTime() - today.getTime()) / 86400000));
  const payday = pay ? { title: pay.title, date: pay.date!, amount: pay.amount } : null;

  const before = open.filter((i) => parseDay(i.date!) < end && i.id !== pay?.id);
  const fixed = before.filter((i) => i.type === 'expense' && !(i.source.flexibleUntil && parseDay(i.source.flexibleUntil) >= end)).reduce((s, i) => s + i.amount, 0);
  const income = before.filter((i) => i.type === 'income').reduce((s, i) => s + i.amount, 0);

  // Budgets tageweise bis zum Gehalt
  const spent = new Map(input.budgets.map((b) => [b.id, Math.abs(b.spentAmount || 0)]));
  const byMonth = new Map<string, number>(); // YYYY-MM -> geplante Budgetsumme (Monat)
  const remainingThisMonth = { v: 0 };
  const thisMonth = monthKey(today);
  for (const t of input.transactions) {
    if (!t.isBudgetTransaction || !t.date) continue;
    const key = t.date.slice(0, 7);
    const planned = Math.abs(Number(t.amount) || 0);
    if (key === thisMonth) remainingThisMonth.v += Math.max(0, planned - (spent.get(t.budgetId || '') || 0));
    else byMonth.set(key, (byMonth.get(key) || 0) + planned);
  }
  const daysIn = (d: Date) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  const leftThisMonth = daysIn(today) - today.getDate() + 1;
  let budgets = 0;
  for (let d = new Date(today); d < end; d.setDate(d.getDate() + 1)) {
    const key = monthKey(d);
    budgets += key === thisMonth ? remainingThisMonth.v / leftThisMonth : (byMonth.get(key) || 0) / daysIn(d);
  }
  budgets = Math.round(budgets * 100) / 100;

  if (input.balances.konto === null) {
    return { free: null, perDay: null, payday, daysLeft, parts: { konto: 0, income, fixed, budgets }, later: null };
  }
  const free = input.balances.konto + income - fixed - budgets;
  const s = spielraum(input);
  const later = s && s.lowest.balance < free && parseDay(s.lowest.date) >= end ? s.lowest : null;
  return { free, perDay: free / daysLeft, payday, daysLeft, parts: { konto: input.balances.konto, income, fixed, budgets }, later };
}

/** "Kann ich mir X im Monat Y leisten?" – engster Stand der nächsten 12 Monate mit dieser Ausgabe am gewählten Tag. */
export function affordAt(input: ForecastInput, amount: number, dateIso: string) {
  const extra = { id: '__wunsch', title: 'Wunsch', amount: -Math.abs(amount), category: 'Wunsch', date: dateIso, type: 'expense' as const, currency: 'EUR', status: 'pending' as const };
  const s = spielraum({ ...input, transactions: [...input.transactions, extra] });
  return s ? { lowest: s.lowest, ok: s.lowest.balance >= 0 } : null;
}
