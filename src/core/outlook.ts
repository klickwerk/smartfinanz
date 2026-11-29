/**
 * Forecast – wie ein Sales-Forecast: Wo lande ich diesen Monat und dieses Jahr?
 * Eine Zahl, eine Quelle: Vergangene Tage kommen aus der Bank, künftige aus dem Plan.
 */
import type { Budget, Transaction } from './types.ts';
import { groupOf, needOf, type CostGroupKey } from './costs.ts';
import { monthKey, toItem, type ForecastItem } from './forecast.ts';

export type Tile = 'haus' | 'familie' | 'firma' | 'budgets';
export const tileOf = (g: CostGroupKey): Tile => (g === 'haus' ? 'haus' : g === 'firma' ? 'firma' : 'familie');

export interface BankRow { id: string; date: string; amount: number; matchedId: string | null; counterparty: string | null; remittance: string | null; kindOf: string | null; category: string | null; ring: string | null; project: string | null; budgetId: string | null }

export interface MonthEntry { item: ForecastItem; status: 'bezahlt' | 'faellig' | 'offen'; amount: number; tile: Tile; suggestion: BankRow | null }
export interface MonthOutlook {
  key: string;
  mode: 'vergangen' | 'laufend' | 'vorschau';
  tiles: Record<Tile, number>;
  plan: Record<Tile, number>;
  total: number;
  income: number;
  entries: MonthEntry[];
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const days = (a: string, b: string) => Math.abs(Date.parse(`${a}T00:00:00`) - Date.parse(`${b}T00:00:00`)) / 86400000;

/** Bankumsatz → Kachel (null = Umbuchung, zählt nicht). */
export function bankTile(r: BankRow, firmaRing = 'firma'): Tile | null {
  if (r.kindOf === 'transfer') return null;
  if (r.kindOf === 'budget' || r.budgetId) return 'budgets';
  if (r.ring === firmaRing || r.project) return 'firma';
  return tileOf(groupOf({ ring: r.ring, category: r.category || '' } as Transaction));
}

/** "Ist das diese Zahlung?" – ähnliche, noch nicht zugeordnete Bankbuchung zu einem offenen Posten. */
export function findSuggestion(item: ForecastItem, bank: BankRow[], taken: Set<string>): BankRow | null {
  if (!item.date) return null;
  const words = item.title.toLowerCase().split(/[^a-zäöüß0-9]+/).filter((w) => w.length >= 3);
  let best: { r: BankRow; score: number } | null = null;
  for (const r of bank) {
    if (taken.has(r.id) || r.matchedId || r.kindOf === 'transfer') continue;
    if ((item.type === 'income') !== (r.amount > 0)) continue;
    const a = Math.abs(r.amount);
    const diff = Math.abs(a - item.amount) / Math.max(1, item.amount);
    if (diff > 0.1 || days(r.date, item.date) > 5) continue;
    const text = `${r.counterparty || ''} ${r.remittance || ''}`.toLowerCase();
    const named = words.some((w) => text.includes(w));
    if (!named && diff > 0.02) continue;
    const score = (named ? 0 : 1) + diff * 5 + days(r.date, item.date) / 10;
    if (!best || score < best.score) best = { r, score };
  }
  return best?.r ?? null;
}

export function monthOutlook(input: {
  key: string; today: Date; transactions: Transaction[]; isDone: (t: Transaction) => boolean;
  budgets: Budget[]; bank: BankRow[]; budgetSpent: number; firmaPersonIds?: Set<string>;
}): MonthOutlook {
  const { key, today } = input;
  const cur = monthKey(today);
  const mode = key < cur ? 'vergangen' : key > cur ? 'vorschau' : 'laufend';
  const t0 = iso(today);
  const tiles: Record<Tile, number> = { haus: 0, familie: 0, firma: 0, budgets: 0 };
  const plan: Record<Tile, number> = { haus: 0, familie: 0, firma: 0, budgets: 0 };
  let income = 0;

  const items = input.transactions.filter((t) => t.date?.slice(0, 7) === key).map((t) => toItem(t, input.isDone, today));
  const posts = items.filter((i) => !i.source.isBudgetTransaction).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const budgetPlan = items.filter((i) => i.source.isBudgetTransaction).reduce((s, i) => s + i.amount, 0);

  // Bank: was schon passiert ist
  const matchedAmount = new Map<string, number>();
  for (const r of input.bank) {
    if (r.matchedId) matchedAmount.set(r.matchedId, Math.abs(r.amount));
    if (mode === 'vorschau') continue;
    const tile = bankTile(r);
    if (!tile) continue;
    if (r.amount > 0) { if (tile !== 'budgets') income += r.amount; continue; }
    tiles[tile] += -r.amount;
  }

  const taken = new Set<string>();
  const entries: MonthEntry[] = posts.map((item) => {
    const tile = tileOf(groupOf(item.source, input.firmaPersonIds));
    const real = matchedAmount.get(item.id);
    const status: MonthEntry['status'] = item.done ? 'bezahlt' : item.date && item.date < t0 ? 'faellig' : 'offen';
    if (item.type === 'expense') plan[tile] += item.amount;
    // Künftiges (und Fälliges im laufenden Monat) kommt aus dem Plan
    const fromPlan = mode === 'vorschau' || (mode === 'laufend' && !item.done);
    if (fromPlan) {
      if (item.type === 'income') income += item.amount;
      else tiles[tile] += item.amount;
    }
    const suggestion = status === 'faellig' || (status === 'offen' && mode === 'laufend' && item.date && item.date <= t0)
      ? findSuggestion(item, input.bank, taken) : null;
    if (suggestion) taken.add(suggestion.id);
    return { item, status, amount: real ?? item.amount, tile, suggestion };
  });

  // Budgets: Vergangenes laut Bank, laufend = ausgegeben + was noch übrig ist, Vorschau = geplant
  plan.budgets = budgetPlan;
  if (mode === 'vorschau') tiles.budgets = budgetPlan;
  if (mode === 'laufend') tiles.budgets = Math.max(tiles.budgets, input.budgetSpent) + Math.max(0, budgetPlan - input.budgetSpent);

  const total = tiles.haus + tiles.familie + tiles.firma + tiles.budgets;
  return { key, mode, tiles, plan, total, income, entries };
}

export interface YearMonth {
  key: string;
  sure: number; // Einnahmen sicher
  likely: number; // wahrscheinlich
  upside: number;
  expense: number; // inkl. Budgets
  kannPosts: number; // verschiebbar
  kannBudgets: number;
  resultSure: number;
  resultAll: number;
  endSure: number | null;
  endAll: number | null;
  expensive: boolean;
  topCosts: { title: string; amount: number }[];
}

/** Zwölf Monate: Ergebnis sicher bis Upside, Kontostand am Monatsende, teure Monate. */
export function yearOutlook(input: {
  today: Date; transactions: Transaction[]; isDone: (t: Transaction) => boolean; budgets: Budget[];
  konto: number | null; monthsAhead?: number; bankSoFar?: { income: number; expense: number };
}): YearMonth[] {
  const today = input.today;
  const t0 = iso(today);
  const cur = monthKey(today);
  const n = input.monthsAhead ?? 12;
  const keys = Array.from({ length: n }, (_, i) => monthKey(new Date(today.getFullYear(), today.getMonth() + i, 1)));
  const spent = new Map(input.budgets.map((b) => [b.id, Math.abs(b.spentAmount || 0)]));
  const kannBudget = new Set(input.budgets.filter((b) => b.ring === 'kann').map((b) => b.id));
  const months = new Map<string, YearMonth & { big: { title: string; amount: number }[] }>(keys.map((key) => [key, {
    key, sure: 0, likely: 0, upside: 0, expense: 0, kannPosts: 0, kannBudgets: 0, resultSure: 0, resultAll: 0, endSure: null, endAll: null, expensive: false, topCosts: [], big: [],
  }]));
  for (const t of input.transactions) {
    const key = t.date?.slice(0, 7);
    const m = key ? months.get(key) : undefined;
    if (!m) continue;
    if (t.isBudgetTransaction) {
      const planned = Math.abs(Number(t.amount) || 0);
      const amount = key === cur ? Math.max(0, planned - (spent.get(t.budgetId || '') || 0)) : planned;
      m.expense += amount;
      if (kannBudget.has(t.budgetId || '')) m.kannBudgets += amount;
      continue;
    }
    const item = toItem(t, input.isDone, today);
    if (item.done) continue;
    if (key === cur && item.date && item.date < t0 && item.type === 'income') continue; // überfällige Einnahme nicht einplanen
    if (item.type === 'income') {
      const c = t.certainty || 'sicher';
      if (c === 'upside') m.upside += item.amount; else if (c === 'wahrscheinlich') m.likely += item.amount; else m.sure += item.amount;
    } else {
      m.expense += item.amount;
      if (needOf(t) === 'kann' && t.ring !== 'firma') m.kannPosts += item.amount;
      m.big.push({ title: t.title, amount: item.amount });
    }
  }
  const list = [...months.values()];
  const avg = list.reduce((s, m) => s + m.expense, 0) / Math.max(1, list.length);
  let endS = input.konto;
  let endA = input.konto;
  return list.map((m) => {
    const so = m.key === cur ? input.bankSoFar : undefined;
    const resultSure = m.sure + (so?.income || 0) - m.expense - (so?.expense || 0);
    const resultAll = resultSure + m.likely + m.upside;
    // Kontostand: heute steht schon alles Vergangene drin, also nur Offenes dazurechnen
    if (endS !== null) endS += m.sure - m.expense;
    if (endA !== null) endA += m.sure + m.likely + m.upside - m.expense;
    return {
      key: m.key, sure: m.sure + (so?.income || 0), likely: m.likely, upside: m.upside, expense: m.expense + (so?.expense || 0),
      kannPosts: m.kannPosts, kannBudgets: m.kannBudgets, resultSure, resultAll, endSure: endS, endAll: endA,
      expensive: m.expense > avg * 1.2 && m.expense - avg > 150,
      topCosts: m.big.sort((a, b) => b.amount - a.amount).slice(0, 3),
    };
  });
}

/** Vorwarnung: Ein Monat in ≥ 2 Monaten wird eng → ab jetzt monatlich X zurücklegen. */
export interface Warning { key: string; gap: number; monthsLeft: number; rate: number; reasons: string[] }
export function earlyWarnings(year: YearMonth[], today: Date): Warning[] {
  const out: Warning[] = [];
  for (const [i, m] of year.entries()) {
    if (i < 2) continue;
    const gap = Math.max(-m.resultSure, m.endSure !== null && m.endSure < 0 ? -m.endSure : 0);
    if (gap < 50 && !m.expensive) continue;
    const need = gap >= 50 ? gap : m.expense - year.reduce((s, x) => s + x.expense, 0) / year.length;
    if (need < 50) continue;
    out.push({ key: m.key, gap: need, monthsLeft: i, rate: Math.ceil(need / i / 10) * 10, reasons: m.topCosts.map((c) => c.title) });
  }
  void today;
  return out.slice(0, 3);
}
