import { describe, expect, it } from 'vitest';
import { recurringCandidates, type SuggestRow } from './suggest.ts';

const r = (date: string, amount: number, counterparty: string, matchedId: string | null = null): SuggestRow => ({ date, amount, counterparty, category: null, matchedId, kindOf: 'expense', budgetId: null });

describe('Neu erkannte Posten', () => {
  it('erkennt wiederkehrende Abbuchungen ohne Posten', () => {
    const c = recurringCandidates([
      r('2026-09-05', -14.99, 'NETFLIX.COM'), r('2026-10-05', -14.99, 'NETFLIX.COM'),
      r('2026-09-10', -150, 'EVN Energie', 'x'), r('2026-10-10', -152, 'EVN Energie', 'y'),
      r('2026-09-12', -40, 'Hofer'), r('2026-10-02', -95, 'Hofer'),
      r('2026-09-20', -9.19, 'spusu Mobilfunk'), r('2026-10-20', -9.19, 'spusu Mobilfunk'),
    ], ['Handy spusu']);
    expect(c.map((x) => x.name)).toEqual(['NETFLIX.COM']);
    expect(c[0].estimated).toBe(false);
  });
});

import { findDuplicates } from './duplicates.ts';
describe('Dubletten', () => {
  it('findet doppelte Posten, aber nicht Holz 1./2. Lieferung mit anderem Betrag', () => {
    const t = (title: string, amount: number, date: string, recurrence: any = 'yearly') => ({ id: title + date, title, amount, date, recurrence, type: 'expense' } as any);
    const d = findDuplicates([t('Rauchfangkehrer', -100, '2026-12-15'), t('Rauchfangkehrer', -100, '2027-02-15'), t('Holz 1. Lieferung', -712, '2027-09-09'), t('Holz 2. Lieferung', -680, '2026-12-15')]);
    expect(d.length).toBe(1);
    expect(d[0][0].title).toBe('Rauchfangkehrer');
  });
});
