import { describe, expect, it } from 'vitest';
import { confidence, monthProgress, reviewOrder, type ReviewItem } from './review.ts';

const item = (over: Partial<ReviewItem>): ReviewItem => ({
  source: 'history', id: Math.random().toString(36), date: '2026-11-10', amount: -10, counterparty: 'X', remittance: null, account: 'N26',
  group: 'ausgabe', category: 'Lebensmittel & Drogerie', area: 'privat', project: null, personId: null, budgetId: null, ring: null, by: null, state: null, reviewedAt: null, ...over,
});

describe('confidence', () => {
  it('unsicher, automatisch, sicher', () => {
    expect(confidence(item({ category: 'Sonstiges' }))).toBe('unsicher');
    expect(confidence(item({ category: 'Unklar: MB:f-Überweisungen' }))).toBe('unsicher');
    expect(confidence(item({ source: 'bank', state: 'new', category: null }))).toBe('unsicher');
    expect(confidence(item({}))).toBe('automatisch');
    expect(confidence(item({ by: 'du' }))).toBe('sicher');
    expect(confidence(item({ source: 'bank', state: 'matched', by: null }))).toBe('sicher');
    expect(confidence(item({ group: 'transfer', category: 'Umbuchung' }))).toBe('sicher');
  });
});

describe('reviewOrder & monthProgress', () => {
  it('unsichere zuerst, geprüfte zuletzt', () => {
    const a = item({ id: 'a', category: 'Sonstiges', date: '2026-11-01' });
    const b = item({ id: 'b', date: '2026-11-20' });
    const c = item({ id: 'c', category: 'Sonstiges', reviewedAt: '2026-11-30' });
    expect(reviewOrder([c, b, a]).map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(monthProgress([a, b, c, item({ date: '2026-10-01' })])).toEqual([
      { key: '2026-11', total: 3, reviewed: 1, unsure: 1 },
      { key: '2026-10', total: 1, reviewed: 0, unsure: 0 },
    ]);
  });
});
