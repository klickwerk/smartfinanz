/**
 * Bankumsätze (Enable Banking, AIS) normalisieren und mit geplanten Posten abgleichen.
 * Rein und ohne Imports außer Typen – läuft in der App, in Edge Functions und in Tests.
 */
import type { Transaction } from './types.ts';

export interface BankTx {
  external_key: string;
  booking_date: string; // YYYY-MM-DD
  amount: number; // vorzeichenrichtig: Abbuchung < 0
  currency: string;
  counterparty: string | null;
  remittance: string | null;
  status: string;
}

// deno-lint-ignore no-explicit-any
type Raw = Record<string, any>;

const hash = (s: string) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

/** Enable-Banking-Transaktion → eigenes Format. Gibt null zurück, wenn Pflichtangaben fehlen. */
export function normalizeTransaction(raw: Raw): BankTx | null {
  const amount = Number(raw?.transaction_amount?.amount);
  const date = String(raw?.booking_date || raw?.value_date || raw?.transaction_date || '').slice(0, 10);
  if (!Number.isFinite(amount) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const outgoing = raw.credit_debit_indicator === 'DBIT';
  const signed = (outgoing ? -1 : 1) * Math.abs(amount);
  const counterparty = (outgoing ? raw?.creditor?.name : raw?.debtor?.name) || raw?.creditor?.name || raw?.debtor?.name || null;
  const remittance = Array.isArray(raw?.remittance_information) ? raw.remittance_information.filter(Boolean).join(' ').trim() || null : null;
  // entry_reference ist stabil; transaction_id kann sich laut Doku bei erneutem Abruf ändern
  const key = raw.entry_reference || raw.transaction_id || `h:${hash([date, signed.toFixed(2), counterparty, remittance, raw.status].join('|'))}`;
  return {
    external_key: String(key),
    booking_date: date,
    amount: Math.round(signed * 100) / 100,
    currency: raw?.transaction_amount?.currency || 'EUR',
    counterparty,
    remittance,
    status: raw.status || 'BOOK',
  };
}

const BALANCE_PREFERENCE = ['ITAV', 'CLAV', 'XPCD', 'ITBD', 'CLBD', 'OPAV', 'PRCD'];

/** Bevorzugter Saldo (verfügbar vor gebucht). */
export function pickBalance(balances: Raw[]): { amount: number; type: string; at: string | null } | null {
  const valid = (balances || []).filter((b) => Number.isFinite(Number(b?.balance_amount?.amount)));
  if (!valid.length) return null;
  const rank = (t: string) => {
    const i = BALANCE_PREFERENCE.indexOf(t);
    return i === -1 ? 99 : i;
  };
  const best = [...valid].sort((a, b) => rank(a.balance_type) - rank(b.balance_type))[0];
  return {
    amount: Number(best.balance_amount.amount),
    type: best.balance_type || 'OTHR',
    at: best.last_change_date_time || best.reference_date || null,
  };
}

const words = (s: string | null | undefined) =>
  (s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9äöüß ]/g, ' ').split(/\s+/).filter((w) => w.length >= 3);

const dayDiff = (a: string, b: string) => Math.abs((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);

/**
 * Findet den passenden offenen geplanten Posten zu einem Bankumsatz.
 * Kriterien: gleiche Richtung, Datum ±6 Tage, Betrag nah (fix: ±1 €, schwankt: ±15 %),
 * Namensübereinstimmung gibt Bonus. Bereits vergebene ids werden übersprungen.
 */
export function matchPlanned(tx: BankTx, open: Transaction[], taken: Set<string>): Transaction | null {
  const dir = tx.amount < 0 ? 'expense' : 'income';
  const txWords = new Set([...words(tx.counterparty), ...words(tx.remittance)]);
  let best: { t: Transaction; score: number } | null = null;
  for (const t of open) {
    if (taken.has(t.id) || t.isBudgetTransaction || !t.date || t.type !== dir) continue;
    const days = dayDiff(t.date, tx.booking_date);
    if (days > 6) continue;
    const planned = Math.abs(Number(t.amount) || 0);
    const actual = Math.abs(tx.amount);
    const diff = Math.abs(planned - actual);
    const tolerance = t.kind === 'schwankt' ? Math.max(1, planned * 0.15) : Math.max(1, planned * 0.01);
    const nameHit = [...words(t.title), ...words(t.category)].some((w) => txWords.has(w));
    if (diff > tolerance && !(nameHit && diff <= Math.max(5, planned * 0.25))) continue;
    const score = days + diff / Math.max(1, planned) * 10 - (nameHit ? 5 : 0);
    if (!best || score < best.score) best = { t, score };
  }
  return best?.t ?? null;
}

/** Vorschlag für eine neue Buchung aus einem unbekannten Bankumsatz. */
export function suggestBooking(tx: BankTx): { title: string; type: 'income' | 'expense'; amount: number; date: string } {
  const title = (tx.counterparty || tx.remittance || 'Bankumsatz').replace(/\s+/g, ' ').trim().slice(0, 80);
  return { title, type: tx.amount < 0 ? 'expense' : 'income', amount: Math.abs(tx.amount), date: tx.booking_date };
}
