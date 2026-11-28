/**
 * Szenarien – "Was, wenn …?" als Stresstest, keine Kündigungspläne.
 * Die KI übersetzt nur eine Frage in Änderungen; gerechnet wird hier, exakt und nachvollziehbar.
 */
import type { Ring, Transaction } from './types.ts';
import { monthKey } from './forecast.ts';

export type ScenarioChange =
  /** Einnahmen, deren Titel oder Kategorie den Text enthalten, fallen ab Monat weg (oder auf einen Betrag). */
  | { type: 'einnahme_aendern'; match: string; ab: string; neuerBetrag?: number }
  /** Ein Ring wird ab Monat pausiert (z. B. Kann) oder um einen Prozentsatz gekürzt. */
  | { type: 'ring_kuerzen'; ring: Ring; ab: string; prozent: number }
  /** Neue monatliche Ausgabe oder Einnahme ab Monat. */
  | { type: 'neu_monatlich'; titel: string; betrag: number; art: 'income' | 'expense'; ring?: Ring; ab: string }
  /** Einmalige Ausgabe oder Einnahme in einem Monat. */
  | { type: 'einmalig'; titel: string; betrag: number; art: 'income' | 'expense'; monat: string };

export interface ScenarioMonth {
  key: string;
  income: number;
  expense: number;
  rest: number;
  balance: number | null; // Kontostand am Monatsende (wenn Startstand bekannt)
}

export interface ScenarioResult {
  months: ScenarioMonth[];
  baseline: ScenarioMonth[];
  /** Erster Monat, in dem der Kontostand unter 0 fällt; null = reicht. */
  firstShortMonth: string | null;
  endBalance: number | null;
  baselineEndBalance: number | null;
  /** Monate, die die Rücklagen den Muss-Ring tragen, mit Szenario. */
  autonomyMonths: number | null;
  applied: string[];
}

const nextMonths = (today: Date, count: number) =>
  Array.from({ length: count }, (_, i) => monthKey(new Date(today.getFullYear(), today.getMonth() + i, 1)));

const contains = (t: Transaction, match: string) => {
  const m = match.trim().toLowerCase();
  return !!m && (t.title?.toLowerCase().includes(m) || t.category?.toLowerCase().includes(m));
};

const describe = (c: ScenarioChange): string => {
  switch (c.type) {
    case 'einnahme_aendern':
      return c.neuerBetrag ? `${c.match}: ${c.neuerBetrag} € statt bisher, ab ${c.ab}` : `${c.match} fällt ab ${c.ab} weg`;
    case 'ring_kuerzen':
      return c.prozent >= 100 ? `${c.ring}-Ring pausiert ab ${c.ab}` : `${c.ring}-Ring −${c.prozent} % ab ${c.ab}`;
    case 'neu_monatlich':
      return `${c.art === 'income' ? '+' : '−'}${c.betrag} € monatlich „${c.titel}“ ab ${c.ab}`;
    case 'einmalig':
      return `${c.art === 'income' ? '+' : '−'}${c.betrag} € einmalig „${c.titel}“ im ${c.monat}`;
  }
};

/**
 * Spielt die nächsten Monate mit und ohne Änderungen durch.
 * transactions: alle Posten inkl. Wiederholungen und Budgets (expandAll).
 */
export function runScenario(input: {
  transactions: Transaction[];
  changes: ScenarioChange[];
  today: Date;
  months?: number;
  startBalance: number | null;
  reserves: number;
}): ScenarioResult {
  const keys = nextMonths(input.today, Math.max(1, Math.min(24, input.months ?? 6)));

  const simulate = (changes: ScenarioChange[]): ScenarioMonth[] => {
    let balance = input.startBalance;
    return keys.map((key) => {
      let income = 0;
      let expense = 0;
      for (const t of input.transactions) {
        if (!t.date || t.date.slice(0, 7) !== key) continue;
        let amount = Math.abs(Number(t.amount) || 0);
        for (const c of changes) {
          if (c.type === 'einnahme_aendern' && t.type === 'income' && key >= c.ab && contains(t, c.match)) {
            amount = c.neuerBetrag ?? 0;
          }
          if (c.type === 'ring_kuerzen' && t.type === 'expense' && (t.ring || 'muss') === c.ring && key >= c.ab) {
            amount = amount * Math.max(0, 1 - c.prozent / 100);
          }
        }
        if (t.type === 'income') income += amount;
        else expense += amount;
      }
      for (const c of changes) {
        if (c.type === 'neu_monatlich' && key >= c.ab) c.art === 'income' ? (income += c.betrag) : (expense += c.betrag);
        if (c.type === 'einmalig' && key === c.monat) c.art === 'income' ? (income += c.betrag) : (expense += c.betrag);
      }
      const rest = income - expense;
      balance = balance === null ? null : balance + rest;
      return { key, income, expense, rest, balance };
    });
  };

  const baseline = simulate([]);
  const months = simulate(input.changes);
  const firstShort = months.find((m) => m.balance !== null && m.balance < 0);
  const mussNow = input.transactions
    .filter((t) => t.type === 'expense' && (t.ring || 'muss') === 'muss' && t.date?.slice(0, 7) === keys[0])
    .reduce((s, t) => s + Math.abs(Number(t.amount) || 0), 0);
  const mussFactor = input.changes
    .filter((c): c is Extract<ScenarioChange, { type: 'ring_kuerzen' }> => c.type === 'ring_kuerzen' && c.ring === 'muss')
    .reduce((f, c) => f * Math.max(0, 1 - c.prozent / 100), 1);
  const mussScenario = mussNow * mussFactor;

  return {
    months,
    baseline,
    firstShortMonth: firstShort ? firstShort.key : null,
    endBalance: months[months.length - 1]?.balance ?? null,
    baselineEndBalance: baseline[baseline.length - 1]?.balance ?? null,
    autonomyMonths: mussScenario > 0 ? input.reserves / mussScenario : null,
    applied: input.changes.map(describe),
  };
}
