/**
 * Prüf-Liste: Wie sicher ist eine Zuordnung, und in welcher Reihenfolge wird geprüft?
 * unsicher  – nicht zugeordnet, "Sonstiges" oder ausdrücklich unklar
 * automatisch – von einer eingebauten Regel eingeordnet
 * sicher    – von dir, Claude oder einer gelernten Regel bestätigt, oder einem geplanten Posten zugeordnet
 */
export type Confidence = 'unsicher' | 'automatisch' | 'sicher';

export interface ReviewItem {
  source: 'bank' | 'history';
  id: string;
  date: string;
  amount: number;
  counterparty: string | null;
  remittance: string | null;
  account: string;
  group: 'einnahme' | 'ausgabe' | 'transfer';
  category: string | null;
  area: 'privat' | 'firma';
  project: string | null;
  personId: string | null;
  budgetId: string | null;
  ring: 'muss' | 'kann' | 'firma' | null;
  by: string | null; // regel | gelernt | du | claude | null
  state: string | null; // nur Bank: new | auto | matched | booked | ignored
  reviewedAt: string | null;
}

const UNCLEAR = /^(sonstiges|sonstige einnahmen)$|^unklar/i;

export function confidence(i: ReviewItem): Confidence {
  if (i.source === 'bank' && (i.state === 'new' || !i.category && i.group !== 'transfer')) return 'unsicher';
  if (i.category && UNCLEAR.test(i.category)) return 'unsicher';
  if (i.by === 'du' || i.by === 'claude' || i.by === 'gelernt' || i.state === 'matched') return 'sicher';
  if (i.group === 'transfer') return 'sicher';
  return 'automatisch';
}

const RANK: Record<Confidence, number> = { unsicher: 0, automatisch: 1, sicher: 2 };

/** Offene zuerst nach Sicherheit, dann neueste oben; Geprüftes ans Ende. */
export function reviewOrder(items: ReviewItem[]): ReviewItem[] {
  return [...items].sort((a, b) =>
    Number(!!a.reviewedAt) - Number(!!b.reviewedAt)
    || RANK[confidence(a)] - RANK[confidence(b)]
    || b.date.localeCompare(a.date));
}

export interface MonthProgress { key: string; total: number; reviewed: number; unsure: number }

/** Fortschritt je Monat (YYYY-MM), neueste zuerst. */
export function monthProgress(items: Pick<ReviewItem, 'date' | 'reviewedAt' | 'source' | 'state' | 'category' | 'by' | 'group'>[]): MonthProgress[] {
  const m = new Map<string, MonthProgress>();
  for (const i of items) {
    const key = i.date.slice(0, 7);
    const p = m.get(key) || { key, total: 0, reviewed: 0, unsure: 0 };
    p.total++;
    if (i.reviewedAt) p.reviewed++;
    else if (confidence(i as ReviewItem) === 'unsicher') p.unsure++;
    m.set(key, p);
  }
  return [...m.values()].sort((a, b) => b.key.localeCompare(a.key));
}
