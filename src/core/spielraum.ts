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
