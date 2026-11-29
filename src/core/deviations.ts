/**
 * Abweichungs-Hinweise: Was läuft anders als sonst?
 * - Kategorien, in denen der laufende Monat schon über dem üblichen ganzen Monat liegt
 * - der letzte volle Monat gegenüber seinem Schnitt der drei Monate davor
 * - Fixkosten, die anders abgebucht werden als geplant (Preis geändert)
 */
import type { YearRow } from './years.ts';

export interface Deviation {
  kind: 'laufend' | 'letzter' | 'neu' | 'preis';
  key: string;
  title: string;
  area: 'privat' | 'firma';
  now: number;
  usual: number;
  diff: number;
  text: string;
}

const mk = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const eur = (n: number) => `${Math.round(n).toLocaleString('de-AT')} €`;

export function categoryDeviations(rows: YearRow[], today: Date): Deviation[] {
  const cur = mk(today);
  const monthsBack = (n: number) => mk(new Date(today.getFullYear(), today.getMonth() - n, 1));
  const sums = new Map<string, Map<string, number>>(); // kat -> monat -> summe
  const withData = new Set<string>();
  for (const r of rows) {
    const m = r.date.slice(0, 7);
    withData.add(m);
    if (r.group !== 'ausgabe' || r.amount >= 0 || !r.category || r.category === 'Umbuchung') continue;
    const k = `${r.area}|${r.category}`;
    const byM = sums.get(k) || new Map<string, number>();
    byM.set(m, (byM.get(m) || 0) - r.amount);
    sums.set(k, byM);
  }
  const avg = (byM: Map<string, number>, ms: string[]) => {
    const have = ms.filter((m) => withData.has(m));
    return have.length ? have.reduce((s, m) => s + (byM.get(m) || 0), 0) / have.length : null;
  };
  const out: Deviation[] = [];
  const base3 = [1, 2, 3].map(monthsBack);
  const last = monthsBack(1);
  const before3 = [2, 3, 4].map(monthsBack);
  for (const [k, byM] of sums) {
    const [area, category] = k.split('|') as ['privat' | 'firma', string];
    const usual = avg(byM, base3);
    const now = byM.get(cur) || 0;
    if (usual !== null) {
      if (usual < 1 && now >= 100) out.push({ kind: 'neu', key: `n:${k}`, title: category, area, now, usual: 0, diff: now, text: `${eur(now)} diesen Monat, in den drei Monaten davor nichts` });
      else if (usual >= 1 && now > usual * 1.25 && now - usual >= 50) out.push({ kind: 'laufend', key: `l:${k}`, title: category, area, now, usual, diff: now - usual, text: `schon ${eur(now)}, sonst ${eur(usual)} im ganzen Monat` });
    }
    const usualLast = avg(byM, before3);
    const lastV = byM.get(last) || 0;
    if (usualLast !== null && usualLast >= 1 && withData.has(last) && lastV > usualLast * 1.3 && lastV - usualLast >= 80 && !out.some((d) => d.key === `l:${k}`)) {
      out.push({ kind: 'letzter', key: `v:${k}`, title: category, area, now: lastV, usual: usualLast, diff: lastV - usualLast, text: `letzten Monat ${eur(lastV)}, sonst ${eur(usualLast)}` });
    }
  }
  return out.sort((a, b) => b.diff - a.diff);
}

/** Fixkosten mit anderem Betrag als geplant: letzte Abbuchung je Planposten gegen den Planbetrag. */
export function priceChanges(
  plans: { id: string; title: string; amount: number; area: 'privat' | 'firma' }[],
  matches: { matchedId: string; amount: number; date: string }[],
): Deviation[] {
  const latest = new Map<string, { amount: number; date: string }>();
  for (const m of matches) {
    const id = m.matchedId.slice(0, 36);
    const cur = latest.get(id);
    if (!cur || cur.date < m.date) latest.set(id, { amount: Math.abs(m.amount), date: m.date });
  }
  const out: Deviation[] = [];
  for (const p of plans) {
    const l = latest.get(p.id);
    if (!l) continue;
    const plan = Math.abs(p.amount);
    const diff = l.amount - plan;
    if (Math.abs(diff) < 1 || Math.abs(diff) / Math.max(1, plan) < 0.03) continue;
    const fmt = (n: number) => n.toLocaleString('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    out.push({ kind: 'preis', key: `p:${p.id}`, title: p.title, area: p.area, now: l.amount, usual: plan, diff,
      text: `${diff > 0 ? 'teurer' : 'günstiger'}: zuletzt ${fmt(l.amount)} € statt geplant ${fmt(plan)} €` });
  }
  return out.sort((a, b) => b.diff - a.diff);
}
