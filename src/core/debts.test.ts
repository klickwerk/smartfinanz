import { describe, expect, it } from 'vitest';
import { debtStatus, payoff, type Debt } from './debts.ts';

const plan = (over: Partial<Debt>): Debt => ({ id: 'd', name: 'Rate', creditor: null, reference: null, monthlyRate: 69.78, firstDate: '2025-02-01', endDate: '2028-01-01', finalRate: 69.69, balance: null, monthlyCost: null, ...over });

describe('debtStatus', () => {
  it('Ratenplan: 36 Raten Feb 2025 bis Jän 2028, Stand Dezember 2026', () => {
    const s = debtStatus(plan({}), new Date(2026, 11, 5));
    expect(s.paid).toBe(22);
    expect(s.remaining).toBe(14);
    expect(s.remainingAmount).toBeCloseTo(13 * 69.78 + 69.69);
  });
  it('vorbei ist vorbei', () => {
    expect(debtStatus(plan({}), new Date(2028, 3, 1)).remainingAmount).toBe(0);
  });
});

describe('payoff', () => {
  it('Kosten fressen einen Teil der Rate', () => {
    const p = payoff(1158.51, 51, 32.94);
    expect(p.months).toBeGreaterThan(30);
    expect(p.months).toBeLessThan(45);
    expect(p.costs).toBeGreaterThan(500);
    const fast = payoff(1158.51, 100, 32.94);
    expect(fast.months!).toBeLessThan(p.months!);
    expect(fast.costs!).toBeLessThan(p.costs!);
  });
  it('Rate deckt die Kosten nicht', () => {
    expect(payoff(1000, 20, 30).months).toBeNull();
  });
});
