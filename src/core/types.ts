// Kern-Typen, gemeinsam für App (Vite) und Edge Functions (Deno). Keine Imports.

export interface Transaction {
  id: string;
  title: string;
  amount: number;
  category: string;
  date: string;
  type: 'income' | 'expense';
  currency: string; // Changed from fixed union to string to support all currencies
  status: 'completed' | 'pending' | 'overdue' | 'someday';
  description?: string;
  tags?: string[];
  assignedTo?: string; // User who created/is responsible for this transaction
  createdBy?: string; // User ID who created this transaction
  familyId?: string | null; // Family/group this transaction belongs to
  recurrence?: 'none' | 'weekly' | 'monthly' | 'quarterly' | 'yearly' | 'custom'; // custom = in bestimmten Monaten
  months?: number[] | null; // bei custom: Monate 1–12 (z. B. [12, 1, 3])
  recurrenceInterval?: number | null; // bei monthly: alle X Monate
  certainty?: 'sicher' | 'wahrscheinlich' | 'upside' | null; // nur Einnahmen: für den Forecast
  completedDate?: string; // New: Date when transaction was marked as completed
  generatedFrom?: string; // New: ID of the original transaction if this is a generated recurring transaction
  isBudgetTransaction?: boolean; // New: Flag to identify transactions created from budgets
  budgetId?: string; // New: Reference to the original budget ID for budget transactions
  ring?: Ring | null; // Muss / Kann / Firma (nur Ausgaben)
  kind?: CostKind; // fix oder schwankt
  necessity?: 'muss' | 'kann' | null; // nur Firma: unverzichtbar oder verzichtbar
  flexibleUntil?: string | null; // "Kann warten" bis zu diesem Datum
  personId?: string | null; // Person oder Bereich (Finn, Alex, Klickwerk …)
  project?: string | null; // Firmenprojekt (HypeRate, ElevenLabs Voices …)
  endDate?: string | null; // letzte Wiederholung (z. B. letzte Rate)
}

export type Ring = 'muss' | 'kann' | 'firma';
export type CostKind = 'fix' | 'schwankt';

export interface Budget {
  id: string;
  name: string;
  category: string;
  budgetedAmount: number;
  spentAmount: number;
  startDate: string;
  endDate: string;
  recurrence: 'monthly' | 'quarterly' | 'yearly';
  assignedTo?: string;
  familyId?: string | null;
  createdBy?: string;
  color: string;
  description?: string;
  isActive: boolean;
  ring?: Ring;
  kind?: CostKind;
  personId?: string | null;
}
