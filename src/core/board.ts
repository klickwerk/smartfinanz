/**
 * Monats-Board: Jeder geplante Posten steht in genau einer Spalte.
 * Fällig   – Datum ist erreicht, aber noch nicht bezahlt/eingegangen (hier musst du handeln)
 * Kommt    – kommt später im Monat
 * Erledigt – bezahlt bzw. eingegangen (abgehakt oder von der Bank erkannt)
 * Budgets (schwankende Töpfe) laufen separat und stehen hier nicht drin.
 */
import type { ForecastItem } from './forecast.ts';

export type Column = 'faellig' | 'kommt' | 'erledigt';
export interface BoardColumn { id: Column; items: ForecastItem[]; out: number; in: number }

export function monthBoard(items: ForecastItem[], today: Date): Record<Column, BoardColumn> {
  const t = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const cols: Record<Column, BoardColumn> = {
    faellig: { id: 'faellig', items: [], out: 0, in: 0 },
    kommt: { id: 'kommt', items: [], out: 0, in: 0 },
    erledigt: { id: 'erledigt', items: [], out: 0, in: 0 },
  };
  for (const i of items) {
    if (i.source.isBudgetTransaction) continue;
    const col: Column = i.done ? 'erledigt' : i.date && i.date <= t ? 'faellig' : 'kommt';
    cols[col].items.push(i);
    if (i.type === 'income') cols[col].in += i.amount; else cols[col].out += i.amount;
  }
  cols.faellig.items.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  cols.kommt.items.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  cols.erledigt.items.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  return cols;
}
