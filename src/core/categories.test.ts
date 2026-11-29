import { describe, expect, it } from 'vitest';
import { canonicalCategory, CATEGORIES, categoryOptions } from './categories.ts';

describe('Feste Kategorien', () => {
  it('bildet alte Namen ab', () => {
    const e = (n: string, area: 'privat' | 'firma' = 'privat', project: string | null = null) => canonicalCategory(n, { group: 'ausgabe', area, project });
    const i = (n: string, area: 'privat' | 'firma' = 'privat', project: string | null = null) => canonicalCategory(n, { group: 'einnahme', area, project });
    expect(e('Anschaffungen Haus & Renovierung')).toBe('Haus & Renovierung');
    expect(e('Tristan')).toBe('Kinder');
    expect(e('Firma: SVS', 'firma')).toBe('SVS');
    expect(e('Klickwerk', 'firma')).toBe('Sonstige Firmenkosten');
    expect(e('Irgendwas Neues')).toBe('Sonstiges');
    expect(e('Unklar: MB:f-Überweisungen')).toBe('Unklar: MB:f-Überweisungen');
    expect(i('Gehalt Schaumstoff Müller')).toBe('Gehalt');
    expect(i('Voice Lauren', 'firma', 'ElevenLabs Voices')).toBe('Voice Lauren');
    expect(i('Firma: ElevenLabs Voices', 'firma')).toBe('Umsatz Voices');
    expect(i('Kunden & Plattformen', 'firma')).toBe('Umsatz Klickwerk');
    expect(canonicalCategory('Cashback', { group: 'transfer', area: 'privat' })).toBe('Umbuchung');
  });
  it('Picker zeigt Firma zuerst bei Firma', () => {
    expect(categoryOptions('ausgabe', 'firma')[0].section).toBe('Firmenkosten');
    expect(categoryOptions('ausgabe', 'privat')[0].section).toBe('Wohnen & Haus');
    expect(new Set(CATEGORIES.map((c) => c.name)).size).toBe(CATEGORIES.length);
  });
});
