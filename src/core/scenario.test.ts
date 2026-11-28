import { describe, expect, it } from 'vitest';
import { runScenario } from './scenario.ts';
import { expandAll, isDoneWith, rowToTransaction, signedAmount } from './model.ts';
import type { Transaction } from './types.ts';

const tx = (id: string, title: string, amount: number, date: string, over: Partial<Transaction> = {}): Transaction => ({
  id, title, amount, date, category: title, type: amount >= 0 ? 'income' : 'expense', currency: 'EUR', status: 'pending', recurrence: 'monthly', ...over,
});

const today = new Date(2026, 10, 28);
const base = [
  tx('salary', 'Gehalt', 2400, '2026-11-10'),
  tx('eleven', 'ElevenLabs', 800, '2026-11-05', { category: 'Freelance' }),
  tx('rent', 'Wohnen', -950, '2026-11-01', { ring: 'muss' }),
  tx('fun', 'Freizeit', -300, '2026-11-15', { ring: 'kann' }),
];
const all = expandAll(base, [], today, 1);

describe('runScenario', () => {
  it('baseline equals scenario without changes and carries the balance', () => {
    const r = runScenario({ transactions: all, changes: [], today, months: 3, startBalance: 1000, reserves: 0 });
    expect(r.months.map((m) => m.rest)).toEqual([1950, 1950, 1950]);
    expect(r.endBalance).toBe(1000 + 3 * 1950);
    expect(r.baselineEndBalance).toBe(r.endBalance);
  });

  it('drops an income source from a month on', () => {
    const r = runScenario({ transactions: all, changes: [{ type: 'einnahme_aendern', match: 'elevenlabs', ab: '2026-12' }], today, months: 3, startBalance: 0, reserves: 0 });
    expect(r.months.map((m) => m.income)).toEqual([3200, 2400, 2400]);
    expect(r.applied[0]).toContain('fällt ab 2026-12 weg');
  });

  it('pauses a ring and finds the first short month', () => {
    const paused = runScenario({ transactions: all, changes: [{ type: 'ring_kuerzen', ring: 'kann', ab: '2026-11', prozent: 100 }], today, months: 2, startBalance: 0, reserves: 0 });
    expect(paused.months[0].expense).toBe(950);
    const broke = runScenario({ transactions: all, changes: [{ type: 'einnahme_aendern', match: 'gehalt', ab: '2026-11' }, { type: 'einnahme_aendern', match: 'eleven', ab: '2026-11' }], today, months: 3, startBalance: 1500, reserves: 2500 });
    expect(broke.firstShortMonth).toBe('2026-12');
    expect(broke.autonomyMonths).toBeCloseTo(2500 / 950);
  });

  it('adds one-off and monthly items', () => {
    const r = runScenario({ transactions: all, changes: [{ type: 'einmalig', titel: 'Urlaub', betrag: 2000, art: 'expense', monat: '2026-12' }, { type: 'neu_monatlich', titel: 'Kita', betrag: 200, art: 'expense', ring: 'muss', ab: '2027-01' }], today, months: 3, startBalance: null, reserves: 0 });
    expect(r.months.map((m) => m.expense)).toEqual([1250, 3250, 1450]);
    expect(r.endBalance).toBeNull();
  });
});

describe('model', () => {
  it('maps rows with signed amounts and marks generated occurrences done via the completion set', () => {
    const t = rowToTransaction({ id: 'a', title: 'X', amount: 50, type: 'expense', date: '2026-11-01', recurrence: 'monthly' });
    expect(t.amount).toBe(-50);
    expect(signedAmount(-3, 'income')).toBe(3);
    const occ = expandAll([t], [], today, 0).find((x) => x.generatedFrom === 'a')!;
    expect(isDoneWith(new Set([occ.id]))(occ)).toBe(true);
    expect(isDoneWith(new Set())(occ)).toBe(false);
  });
});
