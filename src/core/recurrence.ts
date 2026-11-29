import type { Transaction } from './types.ts';

export type Recurrence = 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom';

const pad = (n: number) => String(n).padStart(2, '0');
export const toIsoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Datum im Monat `year/month` mit dem gewünschten Tag, begrenzt auf das Monatsende (31. → 28./30.). */
const clampedDate = (year: number, month: number, day: number) =>
  new Date(year, month, Math.min(day, new Date(year, month + 1, 0).getDate()));

/** Stabile ID eines Termins. Format bleibt kompatibel zu gespeicherten Erledigt-Einträgen. */
export const occurrenceId = (sourceId: string, recurrence: string, date: Date) =>
  `${sourceId}_${recurrence}_${date.getFullYear()}_${date.getMonth()}_${date.getDate()}`;

export interface RecurrenceWindow {
  /** Erster sichtbarer Tag (inklusive). Standard: Erster des Vormonats, damit kürzlich Fälliges sichtbar bleibt. */
  from: Date;
  /** Letzter sichtbarer Tag (inklusive). */
  to: Date;
}

export const defaultWindow = (today: Date, yearsAhead = 2): RecurrenceWindow => ({
  from: new Date(today.getFullYear(), today.getMonth() - 1, 1),
  to: new Date(today.getFullYear() + yearsAhead, 11, 31),
});

/** Schritt in Monaten (monthly mit Intervall: alle X Monate). null = kein Monatsrhythmus. */
const monthStep = (t: Pick<Transaction, 'recurrence' | 'recurrenceInterval'>): number | null => {
  if (t.recurrence === 'monthly') return Math.max(1, t.recurrenceInterval || 1);
  if (t.recurrence === 'quarterly') return 3;
  if (t.recurrence === 'yearly') return 12;
  return null;
};

/**
 * Alle Termine eines Postens ab dem Startdatum (inklusive) bis `to`, höchstens `limit` Stück.
 * Kennt: einmalig, wöchentlich, monatlich (auch alle X Monate), vierteljährlich, jährlich und
 * "in bestimmten Monaten" (custom, z. B. Dez/Jän/Mär). Endet am endDate.
 */
export function occurrenceDates(t: Pick<Transaction, 'date' | 'recurrence' | 'recurrenceInterval' | 'months' | 'endDate'>, to: Date, limit = 500): Date[] {
  if (!t.date) return [];
  const start = new Date(`${t.date.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(start.getTime())) return [];
  const out: Date[] = [];
  const ok = (d: Date) => d <= to && !(t.endDate && toIsoDate(d) > t.endDate);
  const rec = t.recurrence || 'none';
  if (rec === 'none') return ok(start) ? [start] : [];
  if (rec === 'weekly') {
    for (let i = 0; out.length < limit; i++) {
      const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i * 7);
      if (!ok(d)) break;
      out.push(d);
    }
    return out;
  }
  const day = start.getDate();
  if (rec === 'custom') {
    const months = new Set((t.months || []).filter((m) => m >= 1 && m <= 12));
    if (!months.size) return ok(start) ? [start] : [];
    for (let i = 0; out.length < limit && i < 600; i++) {
      const d = clampedDate(start.getFullYear(), start.getMonth() + i, day);
      if (!ok(d)) break;
      if (months.has(d.getMonth() + 1)) out.push(d);
    }
    return out;
  }
  const step = monthStep(t);
  if (!step) return ok(start) ? [start] : [];
  for (let i = 0; out.length < limit; i++) {
    const d = clampedDate(start.getFullYear(), start.getMonth() + i * step, day);
    if (!ok(d)) break;
    out.push(d);
  }
  return out;
}

/** Nächster Termin ab `today` (inklusive), als ISO-Datum, oder null. */
export function nextOccurrence(t: Pick<Transaction, 'date' | 'recurrence' | 'recurrenceInterval' | 'months' | 'endDate'>, today: Date): string | null {
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const horizon = new Date(today.getFullYear() + 6, today.getMonth(), 1);
  const d = occurrenceDates(t, horizon, 5000).find((x) => x >= t0);
  return d ? toIsoDate(d) : null;
}

/** Termine pro Jahr (für "pro Jahr" und Monatsraten). */
export function timesPerYear(t: Pick<Transaction, 'recurrence' | 'recurrenceInterval' | 'months'>): number {
  switch (t.recurrence) {
    case 'weekly': return 52;
    case 'monthly': return 12 / Math.max(1, t.recurrenceInterval || 1);
    case 'quarterly': return 4;
    case 'yearly': return 1;
    case 'custom': return (t.months || []).length || 1;
    default: return 0;
  }
}

const MON = ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

/** "Wann" in Klartext: monatlich · vierteljährlich (Jän, Apr, Jul, Okt) · Dez, Jän, Mär · jährlich (Feb) · einmalig. */
export function whenText(t: Pick<Transaction, 'date' | 'recurrence' | 'recurrenceInterval' | 'months'>): string {
  const m = t.date ? Number(t.date.slice(5, 7)) - 1 : 0;
  switch (t.recurrence) {
    case 'weekly': return 'wöchentlich';
    case 'monthly': return (t.recurrenceInterval || 1) > 1 ? `alle ${t.recurrenceInterval} Monate` : 'monatlich';
    case 'quarterly': return `vierteljährlich (${[0, 3, 6, 9].map((k) => MON[(m + k) % 12]).sort((a, b) => MON.indexOf(a) - MON.indexOf(b)).join(', ')})`;
    case 'yearly': return `jährlich (${MON[m]})`;
    case 'custom': {
      const ms = [...(t.months || [])];
      // ab dem Startmonat sortiert, damit Winter-Termine als "Dez, Jän, Mär" lesbar sind
      ms.sort((a, b) => ((a - 1 - m + 12) % 12) - ((b - 1 - m + 12) % 12));
      return ms.map((x) => MON[x - 1]).join(', ');
    }
    default: return 'einmalig';
  }
}

/**
 * Erzeugt die Folgetermine einer wiederkehrenden Buchung innerhalb des Fensters.
 * Der Ursprungstermin selbst wird nicht erneut erzeugt (er ist die gespeicherte Buchung).
 */
export function generateOccurrences(source: Transaction, window: RecurrenceWindow): Transaction[] {
  const recurrence = source.recurrence;
  if (!recurrence || recurrence === 'none' || source.generatedFrom || !source.date) return [];
  const startIso = source.date.slice(0, 10);
  return occurrenceDates(source, window.to)
    .filter((d) => toIsoDate(d) !== startIso && d >= window.from)
    .map((date) => ({
      ...source,
      id: occurrenceId(source.id, recurrence, date),
      date: toIsoDate(date),
      status: 'pending' as const,
      generatedFrom: source.id,
      completedDate: undefined,
    }));
}
