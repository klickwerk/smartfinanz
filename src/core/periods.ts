/**
 * Zeiträume und Vergleichswerte wie im Forecast: Monat, Quartal, Jahr,
 * verglichen mit der Vorperiode oder derselben Periode im Vorjahr.
 * Läuft die Periode noch, wird der Vergleich auf gleich viele Tage gekürzt (fairer Vergleich, "bis heute").
 */
export type Granularity = 'monat' | 'quartal' | 'jahr';
export type CompareMode = 'vorperiode' | 'vorjahr';

export interface Period {
  from: string; // inklusiv, YYYY-MM-DD
  to: string; // exklusiv
  label: string;
  short: string;
  months: number; // abgelaufene Monate (für Rücklage), mind. 1
  running: boolean;
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const MON = ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const MONL = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const LEN: Record<Granularity, number> = { monat: 1, quartal: 3, jahr: 12 };

function startOf(g: Granularity, d: Date): Date {
  if (g === 'jahr') return new Date(d.getFullYear(), 0, 1);
  if (g === 'quartal') return new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3, 1);
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function make(g: Granularity, start: Date, today: Date): Period {
  const end = new Date(start.getFullYear(), start.getMonth() + LEN[g], 1);
  const y = start.getFullYear();
  const q = Math.floor(start.getMonth() / 3) + 1;
  const label = g === 'jahr' ? String(y) : g === 'quartal' ? `Q${q} ${y}` : `${MONL[start.getMonth()]} ${y}`;
  const short = g === 'jahr' ? String(y) : g === 'quartal' ? `Q${q} ${String(y).slice(2)}` : `${MON[start.getMonth()]} ${String(y).slice(2)}`;
  const running = today >= start && today < end;
  const months = running ? (today.getFullYear() - y) * 12 + today.getMonth() - start.getMonth() + 1 : LEN[g];
  return { from: iso(start), to: iso(end), label, short, months: Math.max(1, months), running };
}

/** Periode relativ zu heute: offset 0 = laufend, −1 = davor … */
export function periodAt(g: Granularity, offset: number, today = new Date()): Period {
  const s = startOf(g, today);
  return make(g, new Date(s.getFullYear(), s.getMonth() + offset * LEN[g], 1), today);
}

/** Vergleichsperiode; bei laufender Periode auf dieselbe Anzahl Tage gekürzt. */
export function comparePeriod(p: Period, g: Granularity, mode: CompareMode, today = new Date()): Period {
  const [y, m] = p.from.split('-').map(Number);
  const shift = mode === 'vorjahr' ? 12 : LEN[g];
  const start = new Date(y, m - 1 - shift, 1);
  const c = make(g, start, today);
  if (!p.running) return c;
  const elapsedDays = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1).getTime() - new Date(y, m - 1, 1).getTime()) / 86400000);
  const cut = new Date(start.getFullYear(), start.getMonth(), start.getDate() + elapsedDays);
  const to = iso(cut) < c.to ? iso(cut) : c.to;
  const last = new Date(cut.getFullYear(), cut.getMonth(), cut.getDate() - 1);
  return { ...c, to, months: p.months, label: `${c.label} bis ${last.getDate()}. ${MON[last.getMonth()]}` };
}

export const inPeriod = (date: string, p: Pick<Period, 'from' | 'to'>) => date >= p.from && date < p.to;

/** Veränderung: absolut und in Prozent (null, wenn der Vergleichswert 0 ist). */
export function delta(now: number, before: number): { abs: number; pct: number | null } {
  return { abs: now - before, pct: Math.abs(before) < 0.005 ? null : (now - before) / Math.abs(before) };
}

/** Die letzten n Perioden bis einschließlich offset, älteste zuerst (für den Verlauf). */
export function lastPeriods(g: Granularity, offset: number, n: number, today = new Date()): Period[] {
  return Array.from({ length: n }, (_, i) => periodAt(g, offset - (n - 1 - i), today));
}
