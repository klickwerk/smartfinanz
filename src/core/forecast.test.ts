import { describe, expect, it } from 'vitest';
import { autonomy, freeUntilPayday, monthSummary, ringSummary, upcoming } from './forecast';
import type { Budget, Transaction } from './types.ts';

const tx = (id: string, title: string, amount: number, date: string, over: Partial<Transaction> = {}): Transaction => ({
  id, title, amount, date, category: title, type: amount >= 0 ? 'income' : 'expense', currency: 'EUR', status: 'pending', ...over,
});

const budget: Budget = {
  id: 'b1', name: 'Essen', category: 'Essen', budgetedAmount: 600, spentAmount: 240, startDate: '2026-11-01', endDate: '2026-11-30',
  recurrence: 'monthly', color: '#fff', isActive: true, ring: 'muss', kind: 'schwankt',
};

const transactions: Transaction[] = [
  tx('rent', 'Wohnen', -950, '2026-12-01', { ring: 'muss' }),
  tx('svs', 'SVS', -1245, '2026-11-30', { ring: 'muss' }),
  tx('canva', 'Canva', -62, '2026-11-20', { ring: 'firma' }),
  tx('netflix', 'Kino', -40, '2026-11-25', { ring: 'kann', flexibleUntil: '2026-12-31' }),
  tx('salary', 'Gehalt', 2400, '2026-12-10'),
  tx('eleven', 'ElevenLabs', 160, '2026-12-05'),
  tx('old', 'Holz', -100, '2026-11-02', { ring: 'muss' }),
  tx('ancient', 'Alt', -500, '2025-12-01', { ring: 'muss' }),
  tx('b1_budget_tx', 'Budget: Essen', -600, '2026-11-01', { ring: 'muss', isBudgetTransaction: true, budgetId: 'b1', kind: 'schwankt' }),
];

const done = new Set(['canva', 'old']);
const input = {
  transactions, budgets: [budget], isDone: (t: Transaction) => done.has(t.id), today: new Date(2026, 10, 28),
  balances: { konto: 3000, notgroschen: 6000, steuer: 1380 },
};

describe('forecast', () => {
  it('sums a month into income, expense and rest', () => {
    const m = monthSummary(input, '2026-11');
    expect(m.income).toBe(0);
    expect(m.expense).toBe(1245 + 62 + 40 + 100 + 600);
    expect(m.rest).toBe(-m.expense);
    expect(m.canWaitCount).toBe(1);
    expect(m.items.map((i) => i.id).slice(0, 2)).toEqual(['b1_budget_tx', 'old']);
  });

  it('splits expenses into rings with planned vs. paid (budgets count their spent amount)', () => {
    const [muss, kann, firma] = ringSummary(input, '2026-11');
    expect(muss.planned).toBe(1245 + 100 + 600);
    expect(muss.paid).toBe(100 + 240);
    expect(kann).toMatchObject({ planned: 40, paid: 0, progress: 0 });
    expect(firma).toMatchObject({ planned: 62, paid: 62, progress: 1 });
    expect(muss.groups[0]).toMatchObject({ label: 'SVS', kind: 'fix' });
    expect(muss.groups.find((g) => g.label === 'Essen')?.kind).toBe('schwankt');
  });

  it('lists open items in date order without budgets and without old leftovers', () => {
    expect(upcoming(input, 3).map((i) => i.id)).toEqual(['netflix', 'svs', 'rent']);
    expect(upcoming(input, 10).map((i) => i.id)).not.toContain('ancient');
  });

  it('computes "frei bis zum Gehalt" from balance minus open costs before payday', () => {
    const f = freeUntilPayday(input);
    expect(f.payday?.id).toBe('salary');
    // 3000 + ElevenLabs 160 − SVS 1245 − Wohnen 950; Kino kann warten
    expect(f.free).toBe(3000 + 160 - 1245 - 950);
    expect(f.daysLeft).toBe(12);
    expect(f.perDay).toBeCloseTo(965 / 12);
  });

  it('returns no free amount without a known balance', () => {
    expect(freeUntilPayday({ ...input, balances: { ...input.balances, konto: null } }).free).toBeNull();
  });

  it('computes autonomy as reserves divided by the muss ring', () => {
    const a = autonomy(input);
    expect(a.mussPerMonth).toBe(1945);
    expect(a.months).toBeCloseTo(6000 / 1945);
  });
});
