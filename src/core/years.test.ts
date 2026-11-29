import { describe, expect, it } from 'vitest';
import { availableYears, yearSummary, type YearRow } from './years.ts';

let n = 0;
const row = (date: string, amount: number, group: YearRow['group'], category: string, area: YearRow['area'] = 'privat', account = 'N26'): YearRow =>
  ({ id: String(n++), date, amount, counterparty: category, account, group, category, area });

const rows: YearRow[] = [
  row('2025-01-10', 1000, 'einnahme', 'AMS'), row('2025-01-12', -400, 'ausgabe', 'Lebensmittel'),
  row('2025-02-10', 1000, 'einnahme', 'AMS'), row('2025-02-12', -600, 'ausgabe', 'Lebensmittel'),
  row('2026-03-01', 2000, 'einnahme', 'Gehalt'), row('2026-03-05', -900, 'ausgabe', 'Lebensmittel'),
  row('2026-03-06', 500, 'einnahme', 'Firma: ElevenLabs Voices', 'firma', 'Revolut Business'),
  row('2026-03-07', -300, 'transfer', 'Umbuchung'),
];

describe('yearSummary', () => {
  it('Jahre, Summen ohne Umbuchungen, Ø pro Monat mit Daten', () => {
    expect(availableYears(rows)).toEqual(['2025', '2026']);
    const s = yearSummary(rows, '2026');
    expect(s.income).toBe(2500);
    expect(s.expense).toBe(900);
    expect(s.months).toEqual(['2026-03']);
    expect(s.perMonth.rest).toBe(1600);
    expect(s.firmaIncome).toBe(500);
    expect(s.prev).toEqual({ income: 1000, expense: 500, rest: 500 });
    expect(s.monthly[2]).toEqual({ key: '2026-03', income: 2500, expense: 900 });
    expect(s.accounts.map((a) => a.account).sort()).toEqual(['N26', 'Revolut Business']);
  });
  it('Kategorien mit Vorjahr', () => {
    const food = yearSummary(rows, '2026').categories.find((c) => c.category === 'Lebensmittel')!;
    expect(food).toMatchObject({ group: 'ausgabe', total: 900, perMonth: 900, prevPerMonth: 500 });
    expect(yearSummary(rows, '2025').categories.find((c) => c.category === 'Lebensmittel')!.prevPerMonth).toBeNull();
  });
});
