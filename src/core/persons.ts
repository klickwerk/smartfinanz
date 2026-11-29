/**
 * Pro Person: Was kostet Finn, Henny, Loki … wirklich?
 * Grundlage sind echte Bankumsätze mit "Für wen" (auch in Budgets), ohne Umbuchungen.
 * Dazu der Schnitt der drei Monate davor und die geplanten festen Posten pro Monat.
 */
export interface PersonRow { id: string; date: string; amount: number; personId: string | null; category: string | null; counterparty: string | null }
export interface PersonPlan { personId: string | null; perMonth: number }

export interface PersonSummary {
  personId: string;
  spent: number; // im Monat
  avg3: number | null; // Schnitt der drei Monate davor (null = keine Daten)
  planned: number; // feste Posten pro Monat laut Plan
  categories: { category: string; total: number }[];
  rows: PersonRow[];
}

const prev = (key: string, n: number) => {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 - n, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export function personSummaries(rows: PersonRow[], plans: PersonPlan[], personIds: string[], key: string, dataFrom: string | null): PersonSummary[] {
  // Nur volle Monate mit Bankdaten zählen (Start am 31.8. → ab September)
  const firstFull = dataFrom ? (dataFrom.endsWith('-01') ? dataFrom.slice(0, 7) : prev(dataFrom.slice(0, 7), -1)) : null;
  const back = [1, 2, 3].map((n) => prev(key, n)).filter((m) => !firstFull || m >= firstFull);
  return personIds.map((personId) => {
    const mine = rows.filter((r) => r.personId === personId && r.amount < 0);
    const month = mine.filter((r) => r.date.startsWith(key)).sort((a, b) => b.date.localeCompare(a.date));
    const spent = month.reduce((s, r) => s - r.amount, 0);
    const avg3 = back.length ? mine.filter((r) => back.includes(r.date.slice(0, 7))).reduce((s, r) => s - r.amount, 0) / back.length : null;
    const cats = new Map<string, number>();
    for (const r of month) cats.set(r.category || 'Ohne Kategorie', (cats.get(r.category || 'Ohne Kategorie') || 0) - r.amount);
    return {
      personId, spent, avg3,
      planned: plans.filter((p) => p.personId === personId).reduce((s, p) => s + p.perMonth, 0),
      categories: [...cats.entries()].map(([category, total]) => ({ category, total })).sort((a, b) => b.total - a.total),
      rows: month,
    };
  }).sort((a, b) => b.spent - a.spent || b.planned - a.planned);
}
