import { describe, expect, it } from 'vitest';
import { fixOverview } from './fixkosten.ts';
import type { Transaction } from './types.ts';

const t = (p: Partial<Transaction>): Transaction => ({ id: p.title!, title: 'x', amount: -10, type: 'expense', date: '2026-01-15', recurrence: 'monthly', ring: 'muss', category: 'Sonstiges', ...p } as Transaction);

describe('Fixkosten-Baum', () => {
  it('ordnet Haus, Alltag, Schulden und Firma mit Muss/Kann', () => {
    const o = fixOverview([
      t({ title: 'Müll', amount: -160, recurrence: 'yearly', category: 'Wohnen & Gemeinde' }),
      t({ title: 'Strom EVN', amount: -150, category: 'Strom & Heizen' }),
      t({ title: 'Nachmittagsbetreuung', amount: -200, category: 'Kinder' }),
      t({ title: 'iCloud', amount: -35, ring: 'kann', category: 'Abos & Streaming' }),
      t({ title: 'Rate', amount: -95, category: 'Schulden & Raten' }),
      t({ title: 'Hetzner', amount: -41, ring: 'firma', necessity: 'muss', category: 'Software & SaaS' }),
      t({ title: 'Higgsfield', amount: -29, ring: 'firma', necessity: 'kann', category: 'Software & SaaS' }),
      t({ title: 'Geschenke', amount: -300, recurrence: 'yearly', ring: 'kann', kind: 'schwankt', category: 'Geschenke' }),
      t({ title: 'Winterreifen', amount: -400, recurrence: 'none', date: '2027-10-15', category: 'Auto & Mobilität' }),
      t({ title: 'Kopie', generatedFrom: 'Strom EVN' }),
    ], new Date(2026, 10, 29));
    const [haushalt, schulden, firma] = o.groups;
    expect(haushalt.label).toBe('Haushalt');
    expect(haushalt.groups.map((g) => g.label)).toEqual(['Familie & Alltag', 'Haus', 'Abos & Verträge']);
    expect(haushalt.groups.find((g) => g.key === 'haus')!.perMonth).toBeCloseTo(150 + 160 / 12);
    expect(haushalt.kann).toBe(35);
    expect(schulden.perMonth).toBe(95);
    expect(firma.muss).toBe(41);
    expect(firma.kann).toBe(29);
    expect(o.oneOff.map((i) => i.title)).toEqual(['Winterreifen']);
    expect(JSON.stringify(o)).not.toContain('Geschenke');
  });
});
