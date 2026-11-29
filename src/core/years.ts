/**
 * Jahresübersicht: Summen, Ø pro Monat, Vorjahresvergleich, Kategorien und Datenlage.
 * Umbuchungen sind herausgerechnet. "Ø pro Monat" teilt durch die Monate mit Buchungen,
 * damit Jahre mit Lücken fair verglichen werden.
 */
import type { YearArea, YearGroup } from './history.ts';

export interface YearRow {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number;
  counterparty: string | null;
  account: string;
  group: YearGroup;
  category: string;
  area: YearArea;
}

export interface CategoryLine {
  category: string;
  group: 'einnahme' | 'ausgabe';
  area: YearArea;
  total: number; // positiv
  perMonth: number;
  prevPerMonth: number | null;
  rows: YearRow[];
}

export interface YearSummary {
  year: string;
  months: string[]; // Monate mit Buchungen (YYYY-MM)
  accounts: { account: string; months: string[] }[];
  income: number;
  expense: number;
  firmaIncome: number;
  firmaExpense: number;
  perMonth: { income: number; expense: number; rest: number };
  prev: { income: number; expense: number; rest: number } | null; // Ø pro Monat im Vorjahr
  monthly: { key: string; income: number; expense: number }[]; // 12 Monate
  categories: CategoryLine[];
}

const sumBy = (rows: YearRow[], g: 'einnahme' | 'ausgabe') =>
  rows.filter((r) => r.group === g).reduce((s, r) => s + (g === 'einnahme' ? r.amount : -r.amount), 0);

export function availableYears(rows: YearRow[]): string[] {
  return [...new Set(rows.map((r) => r.date.slice(0, 4)))].sort();
}

function base(rows: YearRow[], year: string) {
  const mine = rows.filter((r) => r.date.startsWith(year));
  const months = [...new Set(mine.map((r) => r.date.slice(0, 7)))].sort();
  const counted = mine.filter((r) => r.group !== 'transfer');
  const n = Math.max(1, months.length);
  const income = sumBy(counted, 'einnahme');
  const expense = sumBy(counted, 'ausgabe');
  return { mine, months, counted, n, income, expense };
}

export function yearSummary(rows: YearRow[], year: string): YearSummary {
  const b = base(rows, year);
  const prevYear = String(Number(year) - 1);
  const p = rows.some((r) => r.date.startsWith(prevYear)) ? base(rows, prevYear) : null;

  const accounts = new Map<string, Set<string>>();
  for (const r of b.mine) (accounts.get(r.account) || accounts.set(r.account, new Set()).get(r.account)!).add(r.date.slice(0, 7));

  const monthly = Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, '0')}`;
    const m = b.counted.filter((r) => r.date.startsWith(key));
    return { key, income: sumBy(m, 'einnahme'), expense: sumBy(m, 'ausgabe') };
  });

  const cats = new Map<string, CategoryLine>();
  for (const r of b.counted) {
    const g = r.group as 'einnahme' | 'ausgabe';
    const key = `${g}|${r.category}`;
    const c = cats.get(key) || { category: r.category, group: g, area: r.area, total: 0, perMonth: 0, prevPerMonth: null, rows: [] };
    c.total += g === 'einnahme' ? r.amount : -r.amount;
    c.rows.push(r);
    cats.set(key, c);
  }
  if (p) {
    const prevCats = new Map<string, number>();
    for (const r of p.counted) {
      const key = `${r.group}|${r.category}`;
      prevCats.set(key, (prevCats.get(key) || 0) + (r.group === 'einnahme' ? r.amount : -r.amount));
    }
    for (const [key, c] of cats) c.prevPerMonth = (prevCats.get(key) || 0) / p.n;
  }
  const categories = [...cats.values()]
    .map((c) => ({ ...c, perMonth: c.total / b.n, rows: c.rows.sort((x, y) => y.date.localeCompare(x.date)) }))
    .sort((x, y) => y.total - x.total);

  return {
    year,
    months: b.months,
    accounts: [...accounts].map(([account, ms]) => ({ account, months: [...ms].sort() })).sort((x, y) => y.months.length - x.months.length),
    income: b.income,
    expense: b.expense,
    firmaIncome: sumBy(b.counted.filter((r) => r.area === 'firma'), 'einnahme'),
    firmaExpense: sumBy(b.counted.filter((r) => r.area === 'firma'), 'ausgabe'),
    perMonth: { income: b.income / b.n, expense: b.expense / b.n, rest: (b.income - b.expense) / b.n },
    prev: p ? { income: p.income / p.n, expense: p.expense / p.n, rest: (p.income - p.expense) / p.n } : null,
    monthly,
    categories,
  };
}
