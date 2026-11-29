import { describe, expect, it } from 'vitest';
import { monthBoard } from './board.ts';
import type { ForecastItem } from './forecast.ts';

const it_ = (id: string, date: string, amount: number, done = false, type: 'income' | 'expense' = 'expense', budget = false): ForecastItem =>
  ({ id, title: id, date, amount, type, ring: 'muss', kind: 'fix', done, canWait: false, source: { id, isBudgetTransaction: budget } as any });

describe('Monats-Board', () => {
  it('sortiert in fällig, kommt und erledigt', () => {
    const b = monthBoard([
      it_('strom', '2026-11-05', 120), it_('miete', '2026-11-01', 500, true), it_('holz', '2026-11-30', 700),
      it_('gehalt', '2026-11-23', 1629, false, 'income'), it_('lebensmittel', '2026-11-01', 400, false, 'expense', true),
    ], new Date(2026, 10, 29));
    expect(b.faellig.items.map((i) => i.id)).toEqual(['strom', 'gehalt']);
    expect(b.faellig.out).toBe(120);
    expect(b.faellig.in).toBe(1629);
    expect(b.kommt.items.map((i) => i.id)).toEqual(['holz']);
    expect(b.erledigt.items.map((i) => i.id)).toEqual(['miete']);
  });
});
