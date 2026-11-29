/**
 * Bankumsätze (Enable Banking, AIS) normalisieren und mit geplanten Posten abgleichen.
 * Rein und ohne Imports außer Typen – läuft in der App, in Edge Functions und in Tests.
 */
import { canonicalCategory } from './categories.ts';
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

// ---------- Automatische Kontierung ----------

export type BankKind = 'budget' | 'plan' | 'transfer' | 'income' | 'expense';

export interface Classification {
  kind: BankKind;
  budgetName?: string; // Budget, dem der Umsatz angerechnet wird (Name-Stichwort)
  budgetId?: string;
  transactionId?: string; // geplanter Posten (Fixkosten), dem der Umsatz entspricht
  category?: string;
  ring?: 'muss' | 'kann' | 'firma' | null;
  personName?: string;
  project?: string;
  by: 'regel' | 'gelernt';
}

export interface LearnedRule {
  pattern: string;
  kind_of: Exclude<BankKind, 'plan'>;
  budget_id?: string | null;
  category?: string | null;
  ring?: 'muss' | 'kann' | 'firma' | null;
  person_id?: string | null;
  project?: string | null;
}

type Builtin = { re: RegExp; c: Omit<Classification, 'by'> };

/** Eingebaute Regeln (Österreich): Reihenfolge = Priorität. */
const BUILTIN: Builtin[] = [
  // Eigene Umbuchungen zwischen Konten, Pockets, Tagesgeld
  { re: /hendrikje( alexis)? wagner|laura hendrikje|payment from laura|tagesgeld|eur personal|negative balance|balance was still negative|vivid money|alexander holzreiter & laura/, c: { kind: 'transfer', category: 'Umbuchung' } },
  // Einnahmen der Selbständigkeit
  { re: /eleven ?labs inc/, c: { kind: 'income', category: 'Umsatz ElevenLabs', personName: 'Klickwerk', project: 'ElevenLabs Voices' } },
  { re: /apple inc|developer proceeds/, c: { kind: 'income', category: 'Umsatz HypeRate (Apple)', personName: 'Klickwerk', project: 'HypeRate' } },
  { re: /google payment/, c: { kind: 'income', category: 'Umsatz HypeRate (Google Play)', personName: 'Klickwerk', project: 'HypeRate' } },
  { re: /corsair|elgato marketplace/, c: { kind: 'income', category: 'Umsatz HypeRate (Elgato Marketplace)', personName: 'Klickwerk', project: 'HypeRate' } },
  { re: /wartbichler/, c: { kind: 'income', category: 'Umsatz Wartbichler', personName: 'Klickwerk', project: 'Kundenprojekte' } },
  { re: /cashback/, c: { kind: 'income', category: 'Cashback' } },
  // Budgets
  { re: /nah.?frisch|hofer|\bspar\b|interspar|eurospar|billa|lidl|penny|metro \d|adeg|bipa|dm-fil|\bdm drogerie|hofgenuss|asia trading|unimarkt|mpreis/, c: { kind: 'budget', budgetName: 'lebensmittel', category: 'Lebensmittel & Drogerie', ring: 'muss' } },
  { re: /\bbp\b|avanti|\bomv\b|\beni\b|shell|turmöl|jet tank|tankstelle/, c: { kind: 'budget', budgetName: 'tanken', category: 'Tanken', ring: 'muss' } },
  { re: /futterhaus|fressnapf|lagerhaus|tierarzt|zoo/, c: { kind: 'budget', budgetName: 'hund', category: 'Hund', ring: 'muss', personName: 'Loki' } },
  { re: /\bkik\b|deichmann|h&m|c&a|takko|primark|new yorker/, c: { kind: 'budget', budgetName: 'kleidung', category: 'Kleidung', ring: 'kann' } },
  { re: /trafik|tabak/, c: { kind: 'budget', budgetName: 'zigaretten', category: 'Zigaretten', ring: 'kann', personName: 'Alex' } },
  { re: /roblox/, c: { kind: 'budget', budgetName: 'roblox', category: 'Roblox', ring: 'kann', personName: 'Finn' } },
  { re: /aquacity|kids ?world|boulder|smyths|trampolin|kino|cineplexx|freerunning/, c: { kind: 'budget', budgetName: 'unternehmungen', category: 'Unternehmungen mit Finn', ring: 'kann', personName: 'Finn' } },
  { re: /cash at|geldautomat|bankomat/, c: { kind: 'budget', budgetName: 'bargeld', category: 'Bargeld', ring: 'kann' } },
  { re: /mcdonald|burger king|schluckspecht|gastr|pizzeria|cafe|kebap|döner|sumup|pemmer|parkhaus|car park|verkehrsverbund|playstation|steamgames|battle\.net|blizzard|epic games(?!.*crew)/, c: { kind: 'budget', budgetName: 'freizeit', category: 'Freizeit & Kleinkram', ring: 'kann' } },
  // Ausgaben ohne Budget
  { re: /amazon(?! prim)|\bobi\b|hornbach|bauhaus|benuta|ikea|xxxlutz|möbelix|pagro/, c: { kind: 'expense', category: 'Anschaffungen Haus & Renovierung', ring: 'kann' } },
  { re: /amazon prim/, c: { kind: 'expense', category: 'Abos', ring: 'kann' } },
  { re: /apotheke|arzt|ordination/, c: { kind: 'expense', category: 'Gesundheit', ring: 'muss' } },
  { re: /suno|kits ai|higgsfield|midjourney|runway|cursor|github|vercel|netlify|supabase|easyname|united-domains/, c: { kind: 'expense', category: 'SaaS', ring: 'firma', personName: 'Klickwerk' } },
  { re: /sparkasse|inkasso|proceed collection/, c: { kind: 'expense', category: 'Schulden', ring: 'muss' } },
  // Personen
  { re: /alexander holzreiter/, c: { kind: 'expense', category: 'An Alex', ring: 'kann', personName: 'Alex' } },
  { re: /tristan/, c: { kind: 'expense', category: 'Tristan', ring: 'kann', personName: 'Tristan' } },
  { re: /finn holzreiter/, c: { kind: 'expense', category: 'Finn', ring: 'muss', personName: 'Finn' } },
];

const haystack = (tx: Pick<BankTx, 'counterparty' | 'remittance'>) =>
  `${tx.counterparty || ''} ${tx.remittance || ''}`.toLowerCase();

/** Fixkosten wiedererkennen: wiederkehrender geplanter Posten mit passendem Namen und ähnlichem Betrag (±25 %). */
/** Abkürzungen in Posten-Titeln, die auf dem Kontoauszug ausgeschrieben stehen. */
const ALIASES: Record<string, string[]> = {
  svs: ['sozialversicherungsanstalt'],
  orf: ['orf-beitrags', 'beitrags'],
  gvu: ['gvu'],
  wow: ['wow', 'sky'],
};
const STOP = new Set(['und', 'der', 'die', 'das', 'für', 'mit', 'von', 'pro', 'abo', 'abos']);

export function matchRecurring(tx: BankTx, planned: Transaction[]): Transaction | null {
  const dir = tx.amount < 0 ? 'expense' : 'income';
  const txWords = new Set([...words(tx.counterparty), ...words(tx.remittance)]);
  for (const [short, long] of Object.entries(ALIASES)) if (long.some((l) => txWords.has(l))) txWords.add(short);
  let best: { t: Transaction; diff: number } | null = null;
  for (const t of planned) {
    if (t.generatedFrom || t.isBudgetTransaction || t.type !== dir || !t.recurrence || t.recurrence === 'none') continue;
    if (!words(t.title).some((w) => !STOP.has(w) && txWords.has(w))) continue;
    const planned$ = Math.abs(Number(t.amount) || 0);
    const diff = Math.abs(planned$ - Math.abs(tx.amount));
    if (diff > Math.max(3, planned$ * 0.25)) continue;
    if (!best || diff < best.diff) best = { t, diff };
  }
  return best?.t ?? null;
}

/**
 * Ordnet einen Bankumsatz ein: gelernte Regeln → Fixkosten → eingebaute Regeln.
 * Gibt null zurück, wenn nichts passt (dann entscheidet der Mensch oder Claude).
 */
export function classify(tx: BankTx, ctx: { rules: LearnedRule[]; planned: Transaction[] }): Classification | null {
  const c = classifyRaw(tx, ctx);
  if (!c || !c.category || c.kind === 'transfer') return c;
  const group = c.kind === 'income' || (c.kind === 'plan' && tx.amount > 0) ? 'einnahme' : 'ausgabe';
  return { ...c, category: canonicalCategory(c.category, { group, area: c.ring === 'firma' || c.project ? 'firma' : 'privat', project: c.project }) };
}

/** Wie classify, aber mit den Kategorienamen der Regeln (für den Verlaufs-Import). */
export function classifyRaw(tx: BankTx, ctx: { rules: LearnedRule[]; planned: Transaction[] }): Classification | null {
  const text = haystack(tx);
  const learned = ctx.rules.find((r) => text.includes(r.pattern.toLowerCase().trim()));
  if (learned) {
    return {
      kind: learned.kind_of, budgetId: learned.budget_id || undefined, category: learned.category || undefined,
      ring: learned.ring ?? null, by: 'gelernt', personName: undefined, project: learned.project || undefined,
    };
  }
  const rec = matchRecurring(tx, ctx.planned);
  if (rec) return { kind: 'plan', transactionId: rec.id, category: rec.category, ring: rec.ring ?? null, project: rec.project || undefined, by: 'regel' };
  for (const b of BUILTIN) {
    if (!b.re.test(text)) continue;
    // Einnahmen nie als Ausgabe-Regel werten und umgekehrt (außer Umbuchungen)
    if (b.c.kind === 'income' && tx.amount < 0) continue;
    // ElevenLabs: Stimme aus dem Verwendungszweck ("ELEVENLABS 3 LAUREN" → Voice Lauren)
    const voice = b.c.project === 'ElevenLabs Voices' ? /elevenlabs\s+\d+\s+([a-zäöüß]+)/i.exec(tx.remittance || '')?.[1] : undefined;
    if (voice) return { ...b.c, category: `Voice ${voice[0].toUpperCase()}${voice.slice(1).toLowerCase()}`, by: 'regel' };
    // Gutschrift bei einer Ausgabe-Regel (z. B. Rückerstattung) mindert dasselbe Budget
    return { ...b.c, by: 'regel' };
  }
  return null;
}

/** Budget-Stichwort → Budget-id (Name enthält das Stichwort). */
export const resolveBudget = (name: string | undefined, budgets: { id: string; name: string }[]) =>
  name ? budgets.find((b) => b.name.toLowerCase().includes(name))?.id : undefined;

/** Lernmuster aus einem Umsatz: der Empfänger ohne Filialnummern. */
export const learnPattern = (tx: Pick<BankTx, 'counterparty' | 'remittance'>) =>
  (tx.counterparty || tx.remittance || '').toLowerCase().replace(/[\d*#]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
