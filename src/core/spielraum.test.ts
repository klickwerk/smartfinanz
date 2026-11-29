import { describe, expect, it } from 'vitest';
import { afterSpending, spielraum } from './spielraum.ts';
import type { ForecastInput } from './forecast.ts';
import type { Budget, Transaction } from './types.ts';

const tx = (id: string, amount: number, date: string, over: Partial<Transaction> = {}): Transaction => ({
  id, title: id, amount, category: id, date, type: amount < 0 ? 'expense' : 'income', currency: 'EUR', status: 'pending', ...over,
});

const input = (transactions: Transaction[], konto: number | null, budgets: Budget[] = []): ForecastInput => ({
  transactions, budgets, isDone: (t) => t.status === 'completed', today: new Date(2026, 11, 5), balances: { konto, notgroschen: 0, steuer: 0 },
});

describe('spielraum', () => {
  it('ohne Kontostand gibt es keinen Spielraum', () => {
    expect(spielraum(input([], null))).toBeNull();
  });

  it('frei ist der engste Moment, nicht der Stand am Ende', () => {
    const s = spielraum(input([
      tx('Holz', -680, '2026-12-15'),
      tx('Gehalt', 1629, '2026-12-23'),
      tx('SVS', -270, '2027-02-28'),
    ], 1000))!;
    expect(s.lowest).toEqual({ date: '2026-12-15', balance: 320 });
    expect(s.free).toBe(320);
    expect(afterSpending(s, 300)).toBe(20);
    expect(s.months[0]).toMatchObject({ key: '2026-12', income: 1629, expense: 680, end: 1949 });
  });

  it('Budgets: laufender Monat nur der Rest, danach voll', () => {
    const budget: Budget = { id: 'b', name: 'Lebensmittel', category: 'x', budgetedAmount: 950, spentAmount: 700, startDate: '2026-12-01', endDate: '2026-12-31', recurrence: 'monthly', color: '', isActive: true };
    const bt = (date: string) => tx(`b_${date}`, -950, date, { isBudgetTransaction: true, budgetId: 'b' });
    const s = spielraum(input([bt('2026-12-01'), bt('2027-01-01')], 2000, [budget]), 1)!;
    expect(s.months[0].budgets).toBe(250);
    expect(s.months[1].budgets).toBe(950);
    expect(s.free).toBe(2000 - 250 - 950);
  });

  it('erledigte und vergangene Posten zählen nicht', () => {
    const s = spielraum(input([
      tx('alt', -500, '2026-12-01'),
      tx('bezahlt', -300, '2026-12-10', { status: 'completed' }),
    ], 800))!;
    expect(s.free).toBe(800);
  });
});
