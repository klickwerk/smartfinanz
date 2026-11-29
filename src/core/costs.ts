/**
 * Kostenliste: jeder Kostenposten eine Zeile, mit echtem Betrag, "Wann" in Klartext,
 * nächster Fälligkeit und Jahressumme. Keine Umrechnung auf den Monat.
 * Gruppen: Haus · Familie & Alltag · Mobilität · Abos & Verträge · Schulden & Raten · Klickwerk.
 * Budgets (frei ausgebbare Töpfe) stehen nicht hier, sondern in Planung.
 */
import type { Transaction } from './types.ts';
import { nextOccurrence, occurrenceDates, timesPerYear, whenText } from './recurrence.ts';

export type CostGroupKey = 'haus' | 'alltag' | 'mobil' | 'vertrag' | 'schulden' | 'firma';
export const COST_GROUPS: { key: CostGroupKey; label: string; emoji: string }[] = [
  { key: 'haus', label: 'Haus', emoji: '🏠' },
  { key: 'alltag', label: 'Familie & Alltag', emoji: '👨‍👩‍👦' },
  { key: 'mobil', label: 'Mobilität', emoji: '🚗' },
  { key: 'vertrag', label: 'Abos & Verträge', emoji: '📄' },
  { key: 'schulden', label: 'Schulden & Raten', emoji: '📉' },
  { key: 'firma', label: 'Klickwerk', emoji: '💼' },
];

const HAUS = ['Wohnen & Gemeinde', 'Strom & Heizen', 'Haus & Renovierung', 'Versicherungen'];
const MOBIL = ['Auto & Mobilität'];
const VERTRAG = ['Abos & Streaming', 'Handy & Internet', 'Bankgebühren', 'Weiterbildung'];
const SCHULD = ['Schulden & Raten', 'Steuern & Behörden'];

export type Need = 'muss' | 'kann';
export const needOf = (t: Transaction): Need => (t.ring === 'firma' ? (t.necessity === 'kann' ? 'kann' : 'muss') : t.ring === 'kann' ? 'kann' : 'muss');

export function groupOf(t: Transaction, firmaPersonIds: Set<string> = new Set()): CostGroupKey {
  if (t.ring === 'firma' || (t.personId && firmaPersonIds.has(t.personId))) return 'firma';
  const c = t.category || '';
  if (SCHULD.includes(c)) return 'schulden';
  if (HAUS.includes(c)) return 'haus';
  if (MOBIL.includes(c)) return 'mobil';
  if (VERTRAG.includes(c)) return 'vertrag';
  return 'alltag';
}

export interface CostItem {
  id: string;
  title: string;
  group: CostGroupKey;
  amount: number; // je Termin
  estimated: boolean; // "ca."
  when: string;
  next: string | null;
  perYear: number; // Summe der Termine in den nächsten 12 Monaten
  need: Need;
  area: 'privat' | 'firma';
  personId: string | null;
  months: number[]; // 12 Werte: Betrag je Monat ab dem laufenden Monat
  source: Transaction;
}

export function costList(base: Transaction[], today: Date, firmaPersonIds: Set<string> = new Set()): CostItem[] {
  const start = new Date(today.getFullYear(), today.getMonth(), 1);
  const end = new Date(today.getFullYear(), today.getMonth() + 12, 0);
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const items: CostItem[] = [];
  for (const t of base) {
    if (t.generatedFrom || t.isBudgetTransaction || !t.date || t.type !== 'expense') continue;
    const amount = Math.abs(Number(t.amount) || 0);
    const next = nextOccurrence(t, today);
    const dates = occurrenceDates(t, end, 2000).filter((d) => d >= start);
    // Vergangene Einmalposten und beendete Verträge weglassen
    if (!next && !dates.some((d) => d >= new Date(t0.getFullYear(), t0.getMonth(), 1))) continue;
    const months = Array(12).fill(0) as number[];
    for (const d of dates) months[(d.getFullYear() - start.getFullYear()) * 12 + d.getMonth() - start.getMonth()] += amount;
    const group = groupOf(t, firmaPersonIds);
    items.push({
      id: t.id, title: t.title, group, amount, estimated: t.kind === 'schwankt', when: whenText(t), next,
      perYear: (t.recurrence && t.recurrence !== 'none') ? amount * timesPerYear(t) : months.reduce((s, v) => s + v, 0),
      need: needOf(t), area: group === 'firma' ? 'firma' : 'privat', personId: t.personId || null, months, source: t,
    });
  }
  return items;
}

export type CostSort = 'next' | 'amount' | 'year';
export function sortCosts(items: CostItem[], by: CostSort): CostItem[] {
  return [...items].sort((a, b) =>
    by === 'amount' ? b.amount - a.amount
      : by === 'year' ? b.perYear - a.perYear
        : (a.next || '9999').localeCompare(b.next || '9999'));
}

/** CSV für Export (Semikolon, deutsches Zahlenformat). */
export function costsCsv(items: CostItem[]): string {
  const label = new Map(COST_GROUPS.map((g) => [g.key, g.label]));
  const n = (v: number) => v.toFixed(2).replace('.', ',');
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const rows = [['Posten', 'Gruppe', 'Betrag', 'geschätzt', 'Wann', 'Nächste', 'Pro Jahr', 'Muss/Kann'].join(';')];
  for (const i of items) rows.push([q(i.title), q(label.get(i.group) || ''), n(i.amount), i.estimated ? 'ja' : 'nein', q(i.when), i.next || '', n(i.perYear), i.need].join(';'));
  return rows.join('\n');
}
