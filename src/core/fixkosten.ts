/**
 * Fixkosten-Baum: Was kostet uns der Alltag fix pro Monat – sortiert, wie man denkt.
 *   Haushalt → Haus (Gemeinde, Müll, Strom, Holz, Versicherung) · Familie & Alltag · Mobilität · Abos & Verträge
 *   Schulden & Raten
 *   Klickwerk → nach Firmenkategorie
 * Jeder Posten ist Muss oder Kann (privat aus dem Ring, Firma aus "necessity").
 * Budgets und schwankende Jahresposten (z. B. Geschenke) gehören nicht hierher, die stehen bei Budgets.
 */
import type { Transaction } from './types.ts';
import { nextDue } from './toepfe.ts';

export type Need = 'muss' | 'kann';
export interface FixItem { id: string; title: string; amount: number; rhythm: 'monthly' | 'quarterly' | 'yearly'; perMonth: number; next: string; need: Need; category: string; source: Transaction }
export interface FixGroup { key: string; label: string; emoji: string; perMonth: number; muss: number; kann: number; groups: FixGroup[]; items: FixItem[] }
export interface FixOverview { groups: FixGroup[]; privat: { muss: number; kann: number }; firma: { muss: number; kann: number }; oneOff: FixItem[] }

const DIV = { monthly: 1, quarterly: 3, yearly: 12 } as const;
const HAUS = ['Wohnen & Gemeinde', 'Strom & Heizen', 'Haus & Renovierung', 'Versicherungen'];
const MOBIL = ['Auto & Mobilität'];
const VERTRAG = ['Abos & Streaming', 'Handy & Internet', 'Bankgebühren', 'Weiterbildung'];
const SCHULD = ['Schulden & Raten', 'Steuern & Behörden'];

const node = (key: string, label: string, emoji: string, groups: FixGroup[] = []): FixGroup => ({ key, label, emoji, perMonth: 0, muss: 0, kann: 0, groups, items: [] });

export function needOf(t: Transaction): Need {
  if (t.ring === 'firma') return t.necessity === 'kann' ? 'kann' : 'muss';
  return t.ring === 'kann' ? 'kann' : 'muss';
}

export function fixOverview(base: Transaction[], today: Date, firmaPersonIds: Set<string> = new Set()): FixOverview {
  const haus = node('haus', 'Haus', '🏠');
  const alltag = node('alltag', 'Familie & Alltag', '👨‍👩‍👦');
  const mobil = node('mobil', 'Mobilität', '🚗');
  const vertrag = node('vertrag', 'Abos & Verträge', '📄');
  const haushalt = node('haushalt', 'Haushalt', '🏡', [haus, alltag, mobil, vertrag]);
  const schulden = node('schulden', 'Schulden & Raten', '📉');
  const firma = node('firma', 'Klickwerk', '💼');
  const firmaCats = new Map<string, FixGroup>();
  const oneOff: FixItem[] = [];
  const horizon = new Date(today.getFullYear() + 1, today.getMonth(), today.getDate());

  for (const t of base) {
    if (t.generatedFrom || t.isBudgetTransaction || !t.date || t.type !== 'expense' || t.kind === 'schwankt') continue;
    const rhythm = (t.recurrence || 'none') as 'monthly' | 'quarterly' | 'yearly' | 'none';
    const next = nextDue(t.date, rhythm, today);
    if (!next || (t.endDate && next > t.endDate)) continue;
    const amount = Math.abs(Number(t.amount) || 0);
    const isFirma = t.ring === 'firma' || (!!t.personId && firmaPersonIds.has(t.personId));
    const category = t.category || 'Sonstiges';
    if (rhythm === 'none') {
      if (new Date(`${next}T00:00:00`) <= horizon) oneOff.push({ id: t.id, title: t.title, amount, rhythm: 'yearly', perMonth: 0, next, need: needOf(t), category, source: t });
      continue;
    }
    const item: FixItem = { id: t.id, title: t.title, amount, rhythm, perMonth: amount / DIV[rhythm], next, need: needOf(t), category, source: t };
    let target: FixGroup;
    if (isFirma) {
      const label = /rücklage/i.test(t.title) ? 'Rücklage Steuer & SVS' : category;
      target = firmaCats.get(label) || node(`firma:${label}`, label, /rücklage/i.test(t.title) ? '🧾' : '•');
      firmaCats.set(label, target);
    } else if (SCHULD.includes(category)) target = schulden;
    else if (HAUS.includes(category)) target = haus;
    else if (MOBIL.includes(category)) target = mobil;
    else if (VERTRAG.includes(category)) target = vertrag;
    else target = alltag;
    target.items.push(item);
  }
  firma.groups = [...firmaCats.values()];

  const sum = (g: FixGroup): FixGroup => {
    g.groups.forEach(sum);
    g.groups = g.groups.filter((c) => c.items.length || c.groups.length).sort((a, b) => b.perMonth - a.perMonth);
    g.items.sort((a, b) => b.perMonth - a.perMonth);
    const all = [...g.items, ...g.groups.flatMap(function flat(c): FixItem[] { return [...c.items, ...c.groups.flatMap(flat)]; })];
    g.muss = all.filter((i) => i.need === 'muss').reduce((s, i) => s + i.perMonth, 0);
    g.kann = all.filter((i) => i.need === 'kann').reduce((s, i) => s + i.perMonth, 0);
    g.perMonth = g.muss + g.kann;
    return g;
  };
  const groups = [haushalt, schulden, firma].map(sum).filter((g) => g.perMonth > 0);
  return {
    groups,
    privat: { muss: haushalt.muss + schulden.muss, kann: haushalt.kann + schulden.kann },
    firma: { muss: firma.muss, kann: firma.kann },
    oneOff: oneOff.sort((a, b) => a.next.localeCompare(b.next)),
  };
}
