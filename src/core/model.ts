// Datenbank-Zeilen ↔ Kern-Typen. Gemeinsam für App und Edge Functions (Deno), keine externen Imports.
import type { Budget, Transaction } from './types.ts';
import { defaultWindow, generateOccurrences } from './recurrence.ts';

/** Einheitliche Vorzeichen-Regel: Ausgaben negativ, Einnahmen positiv (in der DB per CHECK abgesichert). */
export const signedAmount = (amount: unknown, type: Transaction['type'] | undefined): number => {
  const value = Math.abs(Number(amount) || 0);
  return type === 'income' ? value : -value;
};

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

export const rowToTransaction = (row: Row): Transaction => ({
  id: row.id,
  title: row.title,
  amount: signedAmount(row.amount, row.type),
  category: row.category,
  date: row.date,
  type: row.type,
  currency: row.currency || 'EUR',
  status: row.status || 'pending',
  description: row.description ?? undefined,
  tags: row.tags || [],
  assignedTo: row.assigned_to ?? undefined,
  recurrence: row.recurrence || 'none',
  completedDate: row.completed_date ?? undefined,
  generatedFrom: row.generated_from ?? undefined,
  isBudgetTransaction: row.is_budget_transaction || false,
  budgetId: row.budget_id ?? undefined,
  createdBy: row.created_by,
  familyId: row.family_id ?? null,
  ring: row.ring ?? null,
  kind: row.kind || 'fix',
  flexibleUntil: row.flexible_until ?? null,
  necessity: row.necessity ?? null,
  months: row.months ?? null,
  recurrenceInterval: row.recurrence_interval ?? null,
  certainty: row.certainty ?? null,
  personId: row.person_id ?? null,
  project: row.project ?? null,
  endDate: row.end_date ?? null,
});

export const rowToBudget = (row: Row): Budget => ({
  id: row.id,
  name: row.name,
  category: row.category,
  budgetedAmount: Number(row.budgeted_amount) || 0,
  spentAmount: Number(row.spent_amount) || 0,
  startDate: row.start_date,
  endDate: row.end_date,
  recurrence: row.recurrence,
  assignedTo: row.assigned_to ?? undefined,
  familyId: row.family_id ?? null,
  createdBy: row.created_by,
  color: row.color,
  description: row.description ?? undefined,
  isActive: row.is_active !== false,
  ring: row.ring || 'muss',
  kind: row.kind || 'schwankt',
  personId: row.person_id ?? null,
});

/** Ein Budget plant monatlich einen Betrag – als Buchung dargestellt. */
export const budgetToTransaction = (budget: Budget): Transaction => ({
  id: `${budget.id}_budget_tx`,
  title: `Budget: ${budget.name}`,
  amount: -Math.abs(budget.budgetedAmount),
  category: budget.category,
  date: budget.startDate,
  type: 'expense',
  currency: 'EUR',
  status: 'pending',
  assignedTo: budget.assignedTo,
  familyId: budget.familyId ?? null,
  recurrence: budget.recurrence,
  isBudgetTransaction: true,
  budgetId: budget.id,
  ring: budget.ring || 'muss',
  kind: budget.kind || 'schwankt',
  personId: budget.personId ?? null,
  tags: ['Budget'],
  description: budget.description ? `Budget-Zuteilung: ${budget.description}` : `Monatliche Budget-Zuteilung für ${budget.name}`,
});

/** Alle Posten inkl. Budgets und Wiederholungen – die Eingabe für forecast(). */
export const expandAll = (transactions: Transaction[], budgets: Budget[], today: Date, yearsAhead = 2): Transaction[] => {
  const base = [...transactions, ...budgets.filter((b) => b.isActive).map(budgetToTransaction)];
  const window = defaultWindow(today, yearsAhead);
  return [...base, ...base.flatMap((t) => generateOccurrences(t, window))];
};

/** Erledigt: gespeicherter Status oder ein Eintrag in occurrence_completions (für Wiederholungen). */
export const isDoneWith = (completedOccurrences: Set<string>) => (t: Transaction): boolean => {
  if (t.isBudgetTransaction) return false;
  if (t.generatedFrom) return completedOccurrences.has(t.id);
  return t.status === 'completed';
};
