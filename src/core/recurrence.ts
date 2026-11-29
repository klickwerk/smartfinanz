import type { Transaction } from './types.ts';

export type Recurrence = 'monthly' | 'quarterly' | 'yearly';

const STEP_MONTHS: Record<Recurrence, number> = { monthly: 1, quarterly: 3, yearly: 12 };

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

/**
 * Erzeugt die Folgetermine einer wiederkehrenden Buchung innerhalb des Fensters.
 * Der Ursprungstermin selbst wird nicht erneut erzeugt (er ist die gespeicherte Buchung).
 */
export function generateOccurrences(source: Transaction, window: RecurrenceWindow): Transaction[] {
  const recurrence = source.recurrence as Recurrence | undefined;
  if (!recurrence || !(recurrence in STEP_MONTHS) || source.generatedFrom || !source.date) return [];

  const start = new Date(`${source.date}T00:00:00`);
  if (Number.isNaN(start.getTime())) return [];

  const step = STEP_MONTHS[recurrence];
  const day = start.getDate();
  const result: Transaction[] = [];

  for (let i = 1; ; i++) {
    const date = clampedDate(start.getFullYear(), start.getMonth() + i * step, day);
    if (date > window.to) break;
    if (source.endDate && toIsoDate(date) > source.endDate) break;
    if (date < window.from) continue;
    result.push({
      ...source,
      id: occurrenceId(source.id, recurrence, date),
      date: toIsoDate(date),
      status: 'pending',
      generatedFrom: source.id,
      completedDate: undefined,
    });
  }
  return result;
}
