import { describe, expect, it } from 'vitest';
import { personSummaries, type PersonRow } from './persons.ts';

const r = (date: string, amount: number, personId: string | null, category = 'Kleidung'): PersonRow => ({ id: date + amount + personId, date, amount, personId, category, counterparty: 'KIK' });

describe('Pro Person', () => {
  it('summiert den Monat, den Schnitt davor und den Plan', () => {
    const s = personSummaries([
      r('2026-11-27', -8.49, 'finn'), r('2026-11-10', -30, 'finn', 'Kinder'), r('2026-11-12', 15, 'finn'),
      r('2026-10-05', -60, 'finn'), r('2026-09-05', -30, 'finn'),
      r('2026-11-01', -150, 'henny', 'Schulden & Raten'), r('2026-11-02', -99, null),
    ], [{ personId: 'henny', perMonth: 150 }, { personId: 'finn', perMonth: 200 }], ['finn', 'henny', 'loki'], '2026-11', '2026-08-31');
    expect(s.map((x) => x.personId)).toEqual(['henny', 'finn', 'loki']);
    const finn = s.find((x) => x.personId === 'finn')!;
    expect(finn.spent).toBeCloseTo(38.49);
    expect(finn.avg3).toBeCloseTo(45); // Okt+Sep / 2, August zählt nicht (Bank erst ab 31.8.)
    expect(finn.categories[0]).toEqual({ category: 'Kinder', total: 30 });
    expect(finn.planned).toBe(200);
  });
});
