/**
 * Firmentopf – was gehört der Firma, was darf privat entnommen werden?
 *
 * Grundlage sind die echten Bankumsätze der Firma (Projekt gesetzt oder Ring Firma),
 * ohne Umbuchungen. Gewinn = Einnahmen − Ausgaben. Davon geht die Steuer-Rücklage ab
 * (geplanter Monatsbetrag × Monate im Zeitraum) und alles, was schon privat entnommen wurde.
 */
export interface CompanyRow {
  id: string;
  date: string;
  amount: number; // vorzeichenrichtig
  counterparty: string | null;
  category: string | null;
  project: string | null;
}

export interface ProjectGroup {
  project: string;
  income: number;
  expense: number;
  result: number;
  incomeByCategory: { category: string; total: number; rows: CompanyRow[] }[];
  expenses: CompanyRow[];
}

export interface CompanyOverview {
  income: number;
  expense: number;
  profit: number;
  taxReserve: number;
  withdrawn: number;
  available: number; // was noch entnommen werden kann
  projects: ProjectGroup[];
}

export function companyOverview(
  rows: CompanyRow[],
  withdrawals: { amount: number }[],
  opts: { taxReservePerMonth: number; months: number },
): CompanyOverview {
  const map = new Map<string, ProjectGroup>();
  for (const r of rows) {
    const project = r.project || 'Klickwerk allgemein';
    const g = map.get(project) || { project, income: 0, expense: 0, result: 0, incomeByCategory: [], expenses: [] };
    if (r.amount > 0) {
      g.income += r.amount;
      const cat = r.category || 'Einnahmen';
      const c = g.incomeByCategory.find((x) => x.category === cat) || (g.incomeByCategory.push({ category: cat, total: 0, rows: [] }), g.incomeByCategory[g.incomeByCategory.length - 1]);
      c.total += r.amount;
      c.rows.push(r);
    } else {
      g.expense -= r.amount;
      g.expenses.push(r);
    }
    map.set(project, g);
  }
  const projects = [...map.values()].map((g) => ({
    ...g,
    result: g.income - g.expense,
    incomeByCategory: g.incomeByCategory.sort((a, b) => b.total - a.total),
    expenses: g.expenses.sort((a, b) => a.amount - b.amount),
  })).sort((a, b) => b.income - a.income || a.expense - b.expense);
  const income = projects.reduce((s, p) => s + p.income, 0);
  const expense = projects.reduce((s, p) => s + p.expense, 0);
  const profit = income - expense;
  const taxReserve = Math.max(0, opts.taxReservePerMonth * opts.months);
  const withdrawn = withdrawals.reduce((s, w) => s + Math.abs(w.amount), 0);
  return { income, expense, profit, taxReserve, withdrawn, available: profit - taxReserve - withdrawn, projects };
}
