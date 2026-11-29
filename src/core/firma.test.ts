import { describe, expect, it } from 'vitest';
import { companyOverview, type CompanyRow } from './firma.ts';

const row = (id: string, amount: number, project: string | null, category: string | null = null): CompanyRow =>
  ({ id, date: '2026-11-10', amount, counterparty: id, category, project });

describe('companyOverview', () => {
  it('Gewinn je Projekt, Rücklage und Entnahmen ergeben den verfügbaren Firmentopf', () => {
    const o = companyOverview([
      row('a', 420, 'ElevenLabs Voices', 'Voice Lauren'),
      row('b', 380, 'ElevenLabs Voices', 'Voice Lauren'),
      row('c', 20, 'ElevenLabs Voices', 'Voice Alexis'),
      row('d', 129, 'HypeRate', 'Umsatz HypeRate (Apple)'),
      row('e', -41.12, 'HypeRate', 'SaaS'),
      row('f', -270, null, 'Klickwerk'),
    ], [{ amount: 150 }], { taxReservePerMonth: 300, months: 1 });

    expect(o.income).toBe(949);
    expect(o.expense).toBeCloseTo(311.12);
    expect(o.profit).toBeCloseTo(637.88);
    expect(o.available).toBeCloseTo(637.88 - 300 - 150);
    expect(o.projects[0]).toMatchObject({ project: 'ElevenLabs Voices', income: 820 });
    expect(o.projects[0].incomeByCategory.map((c) => [c.category, c.total])).toEqual([['Voice Lauren', 800], ['Voice Alexis', 20]]);
    expect(o.projects.find((p) => p.project === 'HypeRate')!.result).toBeCloseTo(87.88);
    expect(o.projects.find((p) => p.project === 'Klickwerk allgemein')!.expense).toBe(270);
  });
});
