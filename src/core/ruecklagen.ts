/**
 * Zweck-Rücklagen: Für alles, was nicht jeden Monat kommt (Holz, Winterreifen, Versicherungen, WKO …),
 * jeden Monat einen Anteil zur Seite legen. Wie viel sollte heute schon im Topf liegen?
 * Linear: Seit der letzten Zahlung wächst der Soll-Stand gleichmäßig bis zur nächsten.
 */
import type { Transaction } from './types.ts';
import { nextOccurrence, timesPerYear } from './recurrence.ts';

export interface ReserveItem {
  id: string;
  title: string;
  category: string;
  amount: number;
  rhythm: string;
  next: string;
  monthsUntil: number;
  perMonth: number;
  shouldHave: number; // Soll-Stand heute
}

export interface ReservePlan {
  items: ReserveItem[];
  perMonth: number;
  shouldHave: number;
  next90: number; // in den nächsten 90 Tagen fällig
}

const MONTH_MS = 30.4375 * 86400000;

export function reservePlan(base: Transaction[], opts: { today: Date; firmaPersonIds: Set<string> }): ReservePlan {
  const t0 = new Date(opts.today.getFullYear(), opts.today.getMonth(), opts.today.getDate());
  const items: ReserveItem[] = [];
  for (const t of base) {
    if (t.generatedFrom || t.isBudgetTransaction || !t.date || t.type !== 'expense') continue;
    if (t.ring === 'firma' || (t.personId && opts.firmaPersonIds.has(t.personId)) || /rücklage/i.test(t.title)) continue;
    const rhythm = (t.recurrence || 'none') as string;
    const perYear = timesPerYear(t);
    // Monatlich (jeden Monat) zahlt der laufende Monat, das braucht keine Rücklage
    if (rhythm === 'weekly' || (rhythm === 'monthly' && perYear >= 12)) continue;
    const next = nextOccurrence(t, opts.today);
    if (!next) continue;
    const amount = Math.abs(Number(t.amount) || 0);
    if (amount <= 0) continue;
    const monthsUntil = Math.max(0, (new Date(`${next}T00:00:00`).getTime() - t0.getTime()) / MONTH_MS);
    if (rhythm === 'none') {
      // Einmaliges: nur, wenn es in 2 bis 12 Monaten kommt (sonst zahlt es der laufende Monat)
      if (monthsUntil < 2 || monthsUntil > 12 || amount < 100) continue;
      items.push({ id: t.id, title: t.title, category: t.category || t.title, amount, rhythm: 'none', next, monthsUntil, perMonth: amount / monthsUntil, shouldHave: 0 });
      continue;
    }
    const gap = 12 / Math.max(1, perYear); // Monate zwischen zwei Terminen im Schnitt
    const shouldHave = Math.min(amount, Math.max(0, amount * (1 - monthsUntil / gap)));
    items.push({ id: t.id, title: t.title, category: t.category || t.title, amount, rhythm, next, monthsUntil, perMonth: (amount * perYear) / 12, shouldHave });
  }
  items.sort((a, b) => a.next.localeCompare(b.next));
  const in90 = new Date(t0.getTime() + 90 * 86400000);
  return {
    items,
    perMonth: items.reduce((s, i) => s + i.perMonth, 0),
    shouldHave: items.reduce((s, i) => s + i.shouldHave, 0),
    next90: items.filter((i) => new Date(`${i.next}T00:00:00`) <= in90).reduce((s, i) => s + i.amount, 0),
  };
}
