/**
 * Töpfe – die großen Brocken auf einen Blick.
 *
 * Alle Posten werden auf "pro Monat" umgerechnet (Quartal ÷ 3, Jahr ÷ 12, einmalig in den nächsten
 * 12 Monaten ÷ 12) und nach Bereich (Firma / Privat) und Topf (Kategorie bzw. Budget) gruppiert.
 * "Zurücklegen" ist der Monatsanteil aller Zahlungen, die nicht jeden Monat fällig sind.
 */
import type { Budget, Transaction } from './types.ts';

export type Area = 'firma' | 'privat';
export type Rhythm = 'monthly' | 'quarterly' | 'yearly' | 'none';

export interface PotItem {
  id: string;
  title: string;
  amount: number; // je Zahlung, absolut
  rhythm: Rhythm;
  perMonth: number;
  next: string | null; // nächste Fälligkeit ab heute
  source: Transaction;
}

export interface Pot {
  key: string;
  name: string;
  perMonth: number;
  budget?: Budget;
  items: PotItem[];
}

export interface AreaOverview {
  area: Area;
  incomePerMonth: number;
  expensePerMonth: number;
  reservePerMonth: number; // Monatsanteil von Quartals-, Jahres- und Einmalzahlungen
  pots: Pot[]; // Ausgaben-Töpfe, größte zuerst
  incomes: PotItem[];
}

const DIV: Record<Rhythm, number> = { monthly: 1, quarterly: 3, yearly: 12, none: 12 };
const STEP: Record<Exclude<Rhythm, 'none'>, number> = { monthly: 1, quarterly: 3, yearly: 12 };
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Nächster Termin ab heute (oder null, wenn eine Einmalzahlung schon vorbei ist). */
export function nextDue(date: string, rhythm: Rhythm, today: Date): string | null {
  const start = new Date(`${date.slice(0, 10)}T00:00:00`);
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (rhythm === 'none') return start >= t0 ? iso(start) : null;
  const day = start.getDate();
  for (let i = 0; i < 400; i++) {
    const m = start.getMonth() + i * STEP[rhythm];
    const d = new Date(start.getFullYear(), m, Math.min(day, new Date(start.getFullYear(), m + 1, 0).getDate()));
    if (d >= t0) return iso(d);
  }
  return null;
}

export function potOverview(
  base: Transaction[],
  budgets: Budget[],
  opts: { today: Date; firmaPersonIds: Set<string> },
): AreaOverview[] {
  const horizon = new Date(opts.today.getFullYear() + 1, opts.today.getMonth(), opts.today.getDate());
  const areaOf = (t: { ring?: string | null; personId?: string | null; category?: string }, income: boolean): Area => {
    if (t.personId && opts.firmaPersonIds.has(t.personId)) return 'firma';
    if (!income && t.ring === 'firma') return 'firma';
    if (income && /klickwerk|umsatz/i.test(t.category || '')) return 'firma';
    return 'privat';
  };
  const result: Record<Area, AreaOverview> = {
    firma: { area: 'firma', incomePerMonth: 0, expensePerMonth: 0, reservePerMonth: 0, pots: [], incomes: [] },
    privat: { area: 'privat', incomePerMonth: 0, expensePerMonth: 0, reservePerMonth: 0, pots: [], incomes: [] },
  };
  const pots: Record<Area, Map<string, Pot>> = { firma: new Map(), privat: new Map() };

  for (const t of base) {
    if (t.generatedFrom || t.isBudgetTransaction || !t.date) continue;
    const rhythm = (t.recurrence || 'none') as Rhythm;
    const next = nextDue(t.date, rhythm, opts.today);
    if (!next || new Date(`${next}T00:00:00`) > horizon) continue; // vorbei oder erst in über einem Jahr
    const amount = Math.abs(Number(t.amount) || 0);
    const item: PotItem = { id: t.id, title: t.title, amount, rhythm, perMonth: amount / DIV[rhythm], next, source: t };
    const income = t.type === 'income';
    const a = result[areaOf(t, income)];
    if (income) {
      a.incomes.push(item);
      a.incomePerMonth += item.perMonth;
      continue;
    }
    a.expensePerMonth += item.perMonth;
    if (rhythm !== 'monthly') a.reservePerMonth += item.perMonth;
    const key = rhythm === 'none' ? 'einmalig' : `cat:${(t.category || t.title).toLowerCase()}`;
    const name = rhythm === 'none' ? 'Einmalig (nächste 12 Monate)' : t.category || t.title;
    const pot = pots[a.area].get(key) || { key, name, perMonth: 0, items: [] };
    pot.items.push(item);
    pot.perMonth += item.perMonth;
    pots[a.area].set(key, pot);
  }

  for (const b of budgets) {
    if (!b.isActive) continue;
    const a = result[areaOf({ ring: b.ring, personId: b.personId }, false)];
    a.expensePerMonth += b.budgetedAmount;
    pots[a.area].set(`budget:${b.id}`, { key: `budget:${b.id}`, name: b.name, perMonth: b.budgetedAmount, budget: b, items: [] });
  }

  for (const area of ['firma', 'privat'] as Area[]) {
    result[area].pots = [...pots[area].values()]
      .map((p) => ({ ...p, items: p.items.sort((x, y) => y.perMonth - x.perMonth) }))
      .sort((x, y) => y.perMonth - x.perMonth);
    result[area].incomes.sort((x, y) => y.perMonth - x.perMonth);
  }
  return [result.privat, result.firma];
}
