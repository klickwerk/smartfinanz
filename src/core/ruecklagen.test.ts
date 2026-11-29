import { describe, expect, it } from 'vitest';
import { reservePlan } from './ruecklagen.ts';
import { categoryDeviations, priceChanges } from './deviations.ts';
import type { Transaction } from './types.ts';
import type { YearRow } from './years.ts';

const tx = (p: Partial<Transaction>): Transaction => ({ id: p.title || 'x', title: 'x', amount: -100, type: 'expense', date: '2026-01-01', category: 'X', ...p } as Transaction);
const today = new Date(2026, 10, 29);

describe('Zweck-Rücklagen', () => {
  it('rechnet Monatsanteil und Soll-Stand linear bis zur nächsten Zahlung', () => {
    const p = reservePlan([
      tx({ title: 'Winterreifen', amount: -400, recurrence: 'yearly', date: '2026-05-29' }), // nächste 29.5.27 → 6 Monate
      tx({ title: 'Rauchfang', amount: -100, recurrence: 'quarterly', date: '2026-12-29' }), // in 1 Monat
      tx({ title: 'Netflix', amount: -15, recurrence: 'monthly', date: '2026-01-05' }),
      tx({ title: 'Hetzner', amount: -40, recurrence: 'yearly', ring: 'firma', date: '2026-03-01' }),
      tx({ title: 'Couch', amount: -1200, recurrence: 'none', date: '2027-05-29' }),
    ], { today, firmaPersonIds: new Set() });
    expect(p.items.map((i) => i.title)).toEqual(['Rauchfang', 'Winterreifen', 'Couch']);
    const reifen = p.items.find((i) => i.title === 'Winterreifen')!;
    expect(reifen.perMonth).toBeCloseTo(33.33, 1);
    expect(reifen.shouldHave).toBeGreaterThan(195);
    expect(reifen.shouldHave).toBeLessThan(205);
    const rf = p.items.find((i) => i.title === 'Rauchfang')!;
    expect(rf.shouldHave).toBeCloseTo(66.7, 0);
    expect(p.items.find((i) => i.title === 'Couch')!.shouldHave).toBe(0);
    expect(p.next90).toBe(100);
  });
});

const row = (date: string, amount: number, category: string): YearRow => ({ id: date + category + amount, date, amount, counterparty: null, account: 'N26', group: amount > 0 ? 'einnahme' : 'ausgabe', category, area: 'privat' });

describe('Abweichungen', () => {
  it('findet Kategorien über dem Üblichen und Preisänderungen', () => {
    const rows = [
      ...['2026-08', '2026-09', '2026-10'].map((m) => row(`${m}-10`, -200, 'Lebensmittel')),
      row('2026-11-20', -330, 'Lebensmittel'),
      row('2026-11-02', -150, 'Tierarzt'),
      ...['2026-07', '2026-08', '2026-09'].map((m) => row(`${m}-10`, -50, 'Tanken')),
      row('2026-10-10', -200, 'Tanken'),
      row('2026-11-01', 2000, 'Gehalt'),
    ];
    const d = categoryDeviations(rows, today);
    expect(d.map((x) => `${x.kind}:${x.title}`)).toEqual(['neu:Tierarzt', 'letzter:Tanken', 'laufend:Lebensmittel']);
    const p = priceChanges([{ id: 'a', title: 'Netflix', amount: -13.99, area: 'privat' }, { id: 'b', title: 'ORF', amount: -18.59, area: 'privat' }],
      [{ matchedId: 'a', amount: -15.99, date: '2026-11-05' }, { matchedId: 'a', amount: -13.99, date: '2026-10-05' }, { matchedId: 'b', amount: -18.59, date: '2026-11-05' }]);
    expect(p).toHaveLength(1);
    expect(p[0].text).toContain('teurer');
  });
});

import { closingMonth, closingSteps } from './closing.ts';
describe('Monatsabschluss', () => {
  it('zeigt sich Ende des Monats und Anfang des nächsten', () => {
    expect(closingMonth(new Date(2026, 10, 29))).toBe('2026-11');
    expect(closingMonth(new Date(2026, 11, 3))).toBe('2026-11');
    expect(closingMonth(new Date(2026, 0, 2))).toBe('2025-12');
    expect(closingMonth(new Date(2026, 10, 15))).toBeNull();
  });
  it('rechnet Steuer-Topf und Rücklagen', () => {
    const s = closingSteps({ month: '2026-11', firmaIncome: 1000, reserveRate: 0.4, reservePerMonth: 183.2, unreviewed: 0, budgetsLeft: 5 });
    expect(s.map((x) => x.id)).toEqual(['steuer', 'ruecklagen', 'pruefen', 'staende']);
    expect(s[0].amount).toBe(400);
    expect(s[1].amount).toBe(190);
    expect(s[2].auto).toBe(true);
  });
});
