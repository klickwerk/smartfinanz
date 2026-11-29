import { describe, expect, it } from 'vitest';
import { estimateTax, tariff } from './tax.ts';

describe('tariff', () => {
  it('stufenweise', () => {
    expect(tariff(13000)).toBe(0);
    expect(tariff(21992)).toBeCloseTo((21992 - 13539) * 0.2);
    expect(tariff(30000)).toBeCloseTo((21992 - 13539) * 0.2 + (30000 - 21992) * 0.3);
  });
});

describe('estimateTax', () => {
  it('Angestellt plus Firma, Familienbonus ganz', () => {
    const r = estimateTax({ employmentTaxable: 22200, withheldTax: 1100, profit: 14400, svsPaid: 460, familienbonus: 2000 });
    expect(r.profitFreibetrag).toBe(2160);
    expect(r.taxable).toBe(34440);
    expect(r.nachzahlung).toBeGreaterThan(1000);
    expect(r.nachzahlung).toBeLessThan(2500);
    expect(r.svsNachzahlung).toBeGreaterThan(3000);
    expect(r.total).toBe(Math.max(0, r.nachzahlung) + r.svsNachzahlung);
  });
  it('ohne Firma gibt es eher eine Gutschrift', () => {
    const r = estimateTax({ employmentTaxable: 20000, withheldTax: 1200, profit: 0, svsPaid: 0, familienbonus: 2000 });
    expect(r.nachzahlung).toBeLessThan(0);
    expect(r.svsNachzahlung).toBe(0);
  });
});
