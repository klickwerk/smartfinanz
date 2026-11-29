import { describe, expect, it } from 'vitest';
import { nextDue, potOverview } from './toepfe.ts';
import type { Budget, Transaction } from './types.ts';

const today = new Date(2026, 10, 29);
const tx = (id: string, amount: number, date: string, over: Partial<Transaction> = {}): Transaction => ({
  id, title: id, amount, category: id, date, type: amount < 0 ? 'expense' : 'income', currency: 'EUR', status: 'pending', recurrence: 'monthly', ...over,
});

describe('nextDue', () => {
  it('findet den nächsten Termin ab heute', () => {
    expect(nextDue('2027-02-28', 'quarterly', today)).toBe('2027-02-28');
    expect(nextDue('2026-01-15', 'quarterly', today)).toBe('2027-01-15');
    expect(nextDue('2026-01-31', 'monthly', today)).toBe('2026-11-30');
    expect(nextDue('2026-10-01', 'none', today)).toBeNull();
  });
});

describe('potOverview', () => {
  it('rechnet pro Monat, trennt Firma und Privat und gruppiert nach Kategorie', () => {
    const budget: Budget = { id: 'b', name: 'Lebensmittel', category: 'x', budgetedAmount: 950, spentAmount: 0, startDate: '2026-11-01', endDate: '2026-11-30', recurrence: 'monthly', color: '', isActive: true, ring: 'muss' };
    const [privat, firma] = potOverview([
      tx('Gehalt', 1629, '2026-12-23', { category: 'Gehalt' }),
      tx('SVS', -270, '2027-02-28', { recurrence: 'quarterly', ring: 'firma', category: 'Klickwerk' }),
      tx('Starlink', -35, '2026-12-11', { ring: 'firma', category: 'Klickwerk' }),
      tx('Hausversicherung', -223.51, '2027-02-28', { recurrence: 'quarterly', ring: 'muss', category: 'Versicherung' }),
      tx('Holz', -680, '2026-12-15', { recurrence: 'yearly', ring: 'muss', category: 'Brennstoffe' }),
      tx('Winterreifen', -400, '2027-10-15', { recurrence: 'none', ring: 'muss', category: 'Auto' }),
      tx('ElevenLabs', 360, '2026-12-03', { category: 'Umsatz Klickwerk' }),
    ], [budget], { today, firmaPersonIds: new Set() });

    expect(firma.incomePerMonth).toBe(360);
    expect(firma.expensePerMonth).toBeCloseTo(35 + 90);
    expect(firma.pots.find((p) => p.name === 'Klickwerk')!.items.map((i) => i.title)).toEqual(['SVS', 'Starlink']);
    expect(privat.incomePerMonth).toBe(1629);
    expect(privat.reservePerMonth).toBeCloseTo(223.51 / 3 + 680 / 12 + 400 / 12);
    expect(privat.pots[0].name).toBe('Lebensmittel');
    expect(privat.pots.find((p) => p.key === 'einmalig')!.items[0].next).toBe('2027-10-15');
  });
});
