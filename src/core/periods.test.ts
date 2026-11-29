import { describe, expect, it } from 'vitest';
import { comparePeriod, delta, inPeriod, lastPeriods, periodAt } from './periods.ts';

const today = new Date(2026, 10, 29); // 29. Nov 2026

describe('Perioden', () => {
  it('Monat, Quartal, Jahr ab heute', () => {
    expect(periodAt('monat', 0, today)).toMatchObject({ from: '2026-11-01', to: '2026-12-01', label: 'November 2026', running: true, months: 1 });
    expect(periodAt('quartal', 0, today)).toMatchObject({ from: '2026-10-01', to: '2027-01-01', label: 'Q4 2026', months: 2 });
    expect(periodAt('quartal', -1, today)).toMatchObject({ from: '2026-07-01', to: '2026-10-01', running: false, months: 3 });
    expect(periodAt('jahr', -1, today)).toMatchObject({ from: '2025-01-01', to: '2026-01-01', label: '2025', months: 12 });
  });

  it('Vergleich mit Vorperiode und Vorjahr, bei laufender Periode gleich lang', () => {
    const q = periodAt('quartal', 0, today);
    const vq = comparePeriod(q, 'quartal', 'vorperiode', today);
    expect(vq.from).toBe('2026-07-01');
    expect(vq.to).toBe('2026-08-30'); // 60 Tage wie 1. Okt bis 29. Nov
    const vj = comparePeriod(q, 'quartal', 'vorjahr', today);
    expect(vj.from).toBe('2025-10-01');
    expect(vj.to).toBe('2025-11-30');
    const y = comparePeriod(periodAt('jahr', 0, today), 'jahr', 'vorjahr', today);
    expect(y).toMatchObject({ from: '2025-01-01', to: '2025-11-30', label: '2025 bis 29. Nov' });
    const closed = comparePeriod(periodAt('monat', -2, today), 'monat', 'vorjahr', today);
    expect(closed).toMatchObject({ from: '2025-09-01', to: '2025-10-01', label: 'September 2025' });
  });

  it('Datum in Periode, Delta, Verlauf', () => {
    expect(inPeriod('2026-11-29', periodAt('monat', 0, today))).toBe(true);
    expect(inPeriod('2026-12-01', periodAt('monat', 0, today))).toBe(false);
    expect(delta(120, 100)).toEqual({ abs: 20, pct: 0.2 });
    expect(delta(50, 0).pct).toBeNull();
    expect(delta(-50, -100).pct).toBe(0.5);
    expect(lastPeriods('quartal', 0, 4, today).map((p) => p.short)).toEqual(['Q1 26', 'Q2 26', 'Q3 26', 'Q4 26']);
  });
});
