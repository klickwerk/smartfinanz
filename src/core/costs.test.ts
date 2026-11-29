import { describe, expect, it } from 'vitest';
import { costList, costsCsv, sortCosts } from './costs.ts';
import type { Transaction } from './types.ts';

const t = (p: Partial<Transaction>): Transaction => ({ id: p.title!, title: 'x', amount: -10, type: 'expense', date: '2026-01-15', recurrence: 'monthly', ring: 'muss', category: 'Sonstiges', ...p } as Transaction);

describe('Kostenliste', () => {
  it('echte Beträge im Fälligkeitsmonat, Klartext, Jahressumme', () => {
    const list = costList([
      t({ title: 'Rauchfangkehrer', amount: -100, recurrence: 'custom', months: [12, 1, 3], date: '2026-12-15', kind: 'schwankt', category: 'Strom & Heizen' }),
      t({ title: 'Hausversicherung', amount: -224, recurrence: 'yearly', date: '2026-02-01', category: 'Versicherungen' }),
      t({ title: 'Strom EVN', amount: -150, date: '2026-01-05', kind: 'schwankt', category: 'Strom & Heizen' }),
      t({ title: 'Hetzner', amount: -41, ring: 'firma', category: 'Software & SaaS' }),
      t({ title: 'Alt', recurrence: 'none', date: '2025-01-01' }),
    ], new Date(2026, 10, 29));
    const rf = list.find((i) => i.title === 'Rauchfangkehrer')!;
    expect(rf.when).toBe('Dez, Jän, Mär');
    expect(rf.perYear).toBe(300);
    expect(rf.estimated).toBe(true);
    expect(rf.months.slice(0, 5)).toEqual([0, 100, 100, 0, 100]); // Nov, Dez, Jän, Feb, Mär
    const hv = list.find((i) => i.title === 'Hausversicherung')!;
    expect(hv.group).toBe('haus');
    expect(hv.months.filter((v) => v > 0)).toEqual([224]);
    expect(hv.next).toBe('2027-02-01');
    expect(list.find((i) => i.title === 'Hetzner')!.group).toBe('firma');
    expect(list.some((i) => i.title === 'Alt')).toBe(false);
    expect(sortCosts(list, 'next')[0].title).toBe('Strom EVN');
    expect(costsCsv(list).split('\n')[0]).toContain('Posten;Gruppe');
  });
});
