import { describe, expect, it } from 'vitest';
import { generateOccurrences, defaultWindow, occurrenceId } from './recurrence';
import { signedAmount } from './model.ts';
import type { Transaction } from './types.ts';

const tx = (over: Partial<Transaction>): Transaction => ({
  id: 'src', title: 'Gehalt', amount: 1475, category: 'Gehalt', date: '2025-12-10',
  type: 'income', currency: 'EUR', status: 'pending', recurrence: 'monthly', ...over,
});

describe('generateOccurrences', () => {
  const today = new Date(2026, 10, 28); // 28.11.2026
  const window = defaultWindow(today, 0); // 1.10.2026 – 31.12.2026

  it('keeps recently due occurrences visible (from first day of previous month)', () => {
    const dates = generateOccurrences(tx({}), window).map(t => t.date);
    expect(dates).toEqual(['2026-10-10', '2026-11-10', '2026-12-10']);
  });

  it('clamps day 31 to the end of shorter months', () => {
    const dates = generateOccurrences(tx({ date: '2026-08-31' }), { from: new Date(2026, 8, 1), to: new Date(2027, 2, 31) })
      .map(t => t.date);
    expect(dates).toEqual(['2026-09-30', '2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31', '2027-02-28', '2027-03-31']);
  });

  it('steps quarterly and yearly', () => {
    const w = { from: new Date(2026, 0, 1), to: new Date(2027, 11, 31) };
    expect(generateOccurrences(tx({ date: '2026-02-11', recurrence: 'quarterly' }), w).map(t => t.date))
      .toEqual(['2026-05-11', '2026-08-11', '2026-11-11', '2027-02-11', '2027-05-11', '2027-08-11', '2027-11-11']);
    expect(generateOccurrences(tx({ date: '2025-03-01', recurrence: 'yearly' }), w).map(t => t.date))
      .toEqual(['2026-03-01', '2027-03-01']);
  });

  it('never repeats the source date and skips non-recurring or generated items', () => {
    const w = { from: new Date(2025, 0, 1), to: new Date(2026, 0, 31) };
    expect(generateOccurrences(tx({}), w).map(t => t.date)).toEqual(['2026-01-10']);
    expect(generateOccurrences(tx({ recurrence: 'none' }), w)).toEqual([]);
    expect(generateOccurrences(tx({ generatedFrom: 'x' }), w)).toEqual([]);
  });

  it('uses stable occurrence ids (0-based month, compatible with stored completions)', () => {
    const [first] = generateOccurrences(tx({}), window);
    expect(first.id).toBe(occurrenceId('src', 'monthly', new Date(2026, 9, 10)));
    expect(first.id).toBe('src_monthly_2026_9_10');
    expect(first.generatedFrom).toBe('src');
  });
});

describe('signedAmount', () => {
  it('stores expenses negative and income positive regardless of input sign', () => {
    expect(signedAmount(50, 'expense')).toBe(-50);
    expect(signedAmount(-50, 'expense')).toBe(-50);
    expect(signedAmount(-1475, 'income')).toBe(1475);
    expect(signedAmount('12.5', 'income')).toBe(12.5);
    expect(signedAmount('abc', 'expense')).toBe(-0);
  });
});

describe('Enddatum', () => {
  it('Wiederholungen hören nach der letzten Rate auf', async () => {
    const { generateOccurrences } = await import('./recurrence.ts');
    const occ = generateOccurrences(
      { id: 'r', title: 'Rate', amount: -36.04, category: 'Schulden', date: '2026-12-16', type: 'expense', currency: 'EUR', status: 'pending', recurrence: 'monthly', endDate: '2027-03-01' },
      { from: new Date(2026, 10, 1), to: new Date(2028, 11, 31) },
    );
    expect(occ.map((o) => o.date)).toEqual(['2027-01-16', '2027-02-16']);
  });
});

import { nextOccurrence, occurrenceDates, timesPerYear, whenText } from './recurrence.ts';
describe('Wann flexibel', () => {
  const rf = { date: '2026-12-15', recurrence: 'custom' as const, months: [12, 1, 3] };
  it('bestimmte Monate: Rauchfangkehrer Dez, Jän, Mär', () => {
    const d = occurrenceDates(rf, new Date(2027, 11, 31)).map((x) => x.toISOString().slice(0, 7));
    expect(d.length).toBe(4);
    expect(whenText(rf)).toBe('Dez, Jän, Mär');
    expect(timesPerYear(rf)).toBe(3);
    expect(nextOccurrence(rf, new Date(2026, 11, 20))).toBe('2027-01-15');
  });
  it('alle X Monate, wöchentlich, Klartext', () => {
    expect(occurrenceDates({ date: '2026-01-10', recurrence: 'monthly', recurrenceInterval: 2 }, new Date(2026, 6, 1)).length).toBe(3);
    expect(occurrenceDates({ date: '2026-01-01', recurrence: 'weekly' }, new Date(2026, 0, 31)).length).toBe(5);
    expect(whenText({ date: '2026-01-15', recurrence: 'quarterly' })).toBe('vierteljährlich (Jän, Apr, Jul, Okt)');
    expect(whenText({ date: '2026-02-01', recurrence: 'yearly' })).toBe('jährlich (Feb)');
    expect(nextOccurrence({ date: '2026-01-15', recurrence: 'monthly', endDate: '2026-03-31' }, new Date(2026, 5, 1))).toBeNull();
  });
});
