/**
 * forecast – die eine Rechenfunktion für Heute, Ringe, Planung und Ziele.
 * Rein (keine Datenbank, kein React), damit sie testbar ist und überall dieselben Zahlen liefert.
 *
 * Konventionen:
 * - Beträge sind vorzeichenrichtig (Ausgaben < 0, Einnahmen > 0); intern wird mit Absolutwerten gerechnet.
 * - Ausgaben haben einen Ring (muss | kann | firma); fehlt er, zählt die Ausgabe als "muss".
 * - Budget-Buchungen (isBudgetTransaction) planen einen Betrag; bezahlt ist, was im Budget als ausgegeben steht.
 */
import type { Budget, Ring, Transaction } from './types.ts';

export const RINGS: Ring[] = ['muss', 'kann', 'firma'];

export interface ForecastInput {
  transactions: Transaction[]; // inkl. generierter Wiederholungen und Budget-Buchungen
  budgets: Budget[];
  isDone: (t: Transaction) => boolean;
  today: Date;
  balances: { konto: number | null; notgroschen: number; steuer: number };
}

export interface ForecastItem {
  id: string;
  title: string;
  date: string | null;
  amount: number; // absolut
  type: 'income' | 'expense';
  ring: Ring | null;
  kind: 'fix' | 'schwankt';
  done: boolean;
  canWait: boolean;
  source: Transaction;
}

export interface RingSummary {
  ring: Ring;
  planned: number;
  paid: number;
  progress: number; // 0..1
  groups: { label: string; kind: 'fix' | 'schwankt'; planned: number }[];
}

export interface MonthSummary {
  key: string; // YYYY-MM
  income: number;
  expense: number;
  rest: number;
  canWaitCount: number;
  items: ForecastItem[];
}

const pad = (n: number) => String(n).padStart(2, '0');
export const monthKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const parseDay = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00`);

/** Offenes zählt ab dem Ersten des Vormonats; Älteres ist Altlast und verfälscht sonst "Frei". */
export const openWindowStart = (today: Date) => new Date(today.getFullYear(), today.getMonth() - 1, 1);

export function toItem(t: Transaction, isDone: (t: Transaction) => boolean, today: Date): ForecastItem {
  const type = t.type === 'income' ? 'income' : 'expense';
  return {
    id: t.id,
    title: t.title,
    date: t.date || null,
    amount: Math.abs(Number(t.amount) || 0),
    type,
    ring: type === 'income' ? null : (t.ring || 'muss'),
    kind: t.kind || (t.isBudgetTransaction ? 'schwankt' : 'fix'),
    done: isDone(t),
    canWait: !!t.flexibleUntil && parseDay(t.flexibleUntil) >= startOfDay(today),
    source: t,
  };
}

/** Alle Posten eines Monats (YYYY-MM), nach Datum sortiert. */
export function monthSummary(input: ForecastInput, key: string): MonthSummary {
  const items = input.transactions
    .filter((t) => t.date && t.date.slice(0, 7) === key)
    .map((t) => toItem(t, input.isDone, input.today))
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const income = items.filter((i) => i.type === 'income').reduce((s, i) => s + i.amount, 0);
  const expense = items.filter((i) => i.type === 'expense').reduce((s, i) => s + i.amount, 0);
  return { key, income, expense, rest: income - expense, canWaitCount: items.filter((i) => i.canWait).length, items };
}

/** Ringe eines Monats: geplant vs. bezahlt je Muss / Kann / Firma. */
export function ringSummary(input: ForecastInput, key: string): RingSummary[] {
  const { items } = monthSummary(input, key);
  const isCurrentMonth = key === monthKey(input.today);
  return RINGS.map((ring) => {
    const mine = items.filter((i) => i.type === 'expense' && i.ring === ring);
    let planned = 0;
    let paid = 0;
    const groups = new Map<string, { label: string; kind: 'fix' | 'schwankt'; planned: number }>();
    for (const i of mine) {
      planned += i.amount;
      if (i.source.isBudgetTransaction) {
        // Budget: bezahlt ist der im Budget erfasste Verbrauch (nur im laufenden Monat bekannt)
        const budget = input.budgets.find((b) => b.id === i.source.budgetId);
        if (budget && isCurrentMonth) paid += Math.min(Math.abs(budget.spentAmount || 0), i.amount);
      } else if (i.done) {
        paid += i.amount;
      }
      const label = i.source.isBudgetTransaction ? i.title.replace(/^Budget:\s*/, '') : i.source.category || i.title;
      const g = groups.get(label) || { label, kind: i.kind, planned: 0 };
      g.planned += i.amount;
      groups.set(label, g);
    }
    return {
      ring,
      planned,
      paid,
      progress: planned > 0 ? Math.min(1, paid / planned) : 0,
      groups: [...groups.values()].sort((a, b) => b.planned - a.planned),
    };
  });
}

/** Nächste offene Posten ab heute (Überfälliges zuerst). */
export function upcoming(input: ForecastInput, limit = 5): ForecastItem[] {
  return input.transactions
    .filter((t) => t.date && !t.isBudgetTransaction)
    .map((t) => toItem(t, input.isDone, input.today))
    .filter((i) => !i.done && parseDay(i.date!) >= openWindowStart(input.today))
    .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
    .slice(0, limit);
}

export interface FreeUntilPayday {
  /** Nächster Gehaltseingang (größte offene Einnahme in den nächsten 45 Tagen). */
  payday: ForecastItem | null;
  /** Kontostand + offene Einnahmen − offene Ausgaben bis zum Gehalt; null ohne Kontostand. */
  free: number | null;
  perDay: number | null;
  daysLeft: number;
}

/** "Frei bis zum Gehalt": Was nach allen Fixterminen bis zum nächsten Gehalt übrig ist. */
export function freeUntilPayday(input: ForecastInput): FreeUntilPayday {
  const today = startOfDay(input.today);
  const horizon = new Date(today);
  horizon.setDate(horizon.getDate() + 45);
  const open = input.transactions
    .filter((t) => t.date && !t.isBudgetTransaction)
    .map((t) => toItem(t, input.isDone, input.today))
    .filter((i) => !i.done && i.date && parseDay(i.date) <= horizon && parseDay(i.date) >= openWindowStart(input.today));

  const incomes = open.filter((i) => i.type === 'income' && parseDay(i.date!) >= today);
  const largest = incomes.reduce((max, i) => Math.max(max, i.amount), 0);
  // Gehalt = erste Einnahme ab heute, die mindestens halb so groß ist wie die größte
  const payday = incomes.filter((i) => i.amount >= largest / 2).sort((a, b) => a.date!.localeCompare(b.date!))[0] || null;
  const end = payday ? parseDay(payday.date!) : horizon;
  const daysLeft = Math.max(1, Math.round((end.getTime() - today.getTime()) / 86400000));

  if (input.balances.konto === null) return { payday, free: null, perDay: null, daysLeft };

  // Fällig ab heute bis vor dem Gehalt. Überfälliges steckt meist schon im Kontostand und wird
  // in der Liste zum Abhaken angezeigt; "kann warten" bis nach dem Gehalt zählt nicht.
  const before = open.filter((i) => parseDay(i.date!) >= today && parseDay(i.date!) < end && i.id !== payday?.id);
  const out = before
    .filter((i) => i.type === 'expense' && !(i.source.flexibleUntil && parseDay(i.source.flexibleUntil) >= end))
    .reduce((s, i) => s + i.amount, 0);
  const inc = before.filter((i) => i.type === 'income').reduce((s, i) => s + i.amount, 0);
  const free = input.balances.konto + inc - out;
  return { payday, free, perDay: free / daysLeft, daysLeft };
}

/** Autonomie: Monate, die die Rücklagen den Muss-Ring tragen. */
export function autonomy(input: ForecastInput): { months: number | null; mussPerMonth: number; reserves: number } {
  const muss = ringSummary(input, monthKey(input.today)).find((r) => r.ring === 'muss')!.planned;
  const reserves = input.balances.notgroschen;
  return { months: muss > 0 ? reserves / muss : null, mussPerMonth: muss, reserves };
}
