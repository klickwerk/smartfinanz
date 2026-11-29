/**
 * Einordnung für die Jahresübersicht – gleiche Regeln für importierte Kontoauszüge und Bankumsätze.
 *
 * Ergebnis je Buchung: Art (Einnahme, Ausgabe, Umbuchung), Kategorie und Bereich (Privat / Firma).
 * Umbuchungen zwischen eigenen Konten zählen nirgends mit, damit nichts doppelt erscheint.
 * Reihenfolge: Sonderfälle → Regeln für (auch ältere) Empfänger → Regeln des Rechenkerns (bank.ts).
 */
import { classifyRaw } from './bank.ts';
import { canonicalCategory } from './categories.ts';

export type YearGroup = 'einnahme' | 'ausgabe' | 'transfer';
export type YearArea = 'privat' | 'firma';

export interface YearClass {
  group: YearGroup;
  category: string;
  area: YearArea;
  project: string | null;
}

const R = (re: RegExp, group: YearGroup, category: string, area: YearArea = 'privat', project: string | null = null) => ({ re, group, category, area, project });

const RULES = [
  // Umbuchungen / eigenes Geld
  R(/von steuerrücklagen|wurden vom einkommensverteiler|apple pay top-up|top-up by|danke, dass du mit der karte|danke, dass du uns hilfst|exchanged to|investment account|^revolut$|laura wagner|hendrikje|account closure|^cash$|negative balance|eur transfer|tagesgeld|eur personal|^personal\b|referral reward|cashback|einzustecken|pocket|alexander holzreiter & laura|vivid money|^to eur |^von eur |^an eur |^aus eur /, 'transfer', 'Umbuchung'),
  // Einnahmen
  R(/schaumstoff mu/, 'einnahme', 'Gehalt Schaumstoff Müller'),
  R(/itworks/, 'einnahme', 'Gehalt itworks'),
  R(/fyrfeed/, 'einnahme', 'Gehalt Fyrfeed'),
  R(/careerfoundry/, 'einnahme', 'CareerFoundry', 'firma', 'Frühere Projekte'),
  R(/fiverr|visa payments limited|sina collins|paypal europe/, 'einnahme', 'Kunden & Plattformen', 'firma', 'Kundenprojekte'),
  R(/wartbichler|procon-experts|procon experts/, 'einnahme', 'Kunden & Plattformen', 'firma', 'Kundenprojekte'),
  R(/ams nieder|arbeitsmarktförd|bmasgpk/, 'einnahme', 'AMS & Förderungen'),
  R(/willhaben/, 'einnahme', 'Verkäufe (willhaben)'),
  // Firmenkosten
  R(/sozialversicherungsanstalt/, 'ausgabe', 'Firma: SVS', 'firma', 'Klickwerk allgemein'),
  R(/wirtschaftskammer/, 'ausgabe', 'Firma: WKO', 'firma', 'Klickwerk allgemein'),
  R(/hetzner/, 'ausgabe', 'Firma: Software, Geräte & Internet', 'firma', 'HypeRate'),
  R(/izotope|milanote|lexoffice|linkedin|adobe|hubspot|sevdesk|canva|appsumo|you\.com|metricool|landr|copecart|gsuite|carousing bear|passion business|shadow|retirement sale bundle|anthropic|claude\.ai|openai|x corp|we-dev|kalkuel|elevenlabs\.io|elevenlabs bce|grover|starlink|spusu|united-domains|easyname|suno|kits ai|higgsfield|genspark|blitzit|restream|apple\.com\/at|emergent|bolt \(by stackblitz\)|stackblitz|cleverbridge|\belevenlabs\b|twilio|base44|firmoo/, 'ausgabe', 'Firma: Software, Geräte & Internet', 'firma', 'Klickwerk allgemein'),
  // Privat
  R(/techniker krankenkasse/, 'ausgabe', 'Krankenversicherung (DE)'),
  R(/fk munchen|finanzamt|landeshauptstadt muenchen|bundesrepublik deutsch|kvr gewerbewesen|bundesregierung/, 'ausgabe', 'Steuern & Behörden'),
  R(/evn/, 'ausgabe', 'Strom (EVN)'),
  R(/gemeinde|gvu|orf-beitrags/, 'ausgabe', 'Haus: Gemeinde, Müll, ORF'),
  R(/donau versicherung|vav versicherung|wildburger|öamtc|oeamtc/, 'ausgabe', 'Versicherungen'),
  R(/sanitär|sanitar|heizungsinstallation|kuderer|nadlinger|universal versand|hoerhan/, 'ausgabe', 'Haus: Handwerk, Holz & Ofen'),
  R(/inkasso|debtist|volksbank niederösterr.*rate|sparkasse|proceed collection/, 'ausgabe', 'Schulden & Raten'),
  R(/alex holzreiter|alexander holzreiter/, 'ausgabe', 'An Alex'),
  R(/tristan/, 'ausgabe', 'Tristan'),
  R(/finn holzreiter|grimmlinger|lernb[uü]ro/, 'ausgabe', 'Kinder & Games'),
  R(/telefonica|hot telekom|vodafone|a1 telekom/, 'ausgabe', 'Handy & Internet privat'),
  R(/asfinag|westbahn|db vertrieb|öbb|oebb|parkhaus|car park|verkehrsverbund|uber/, 'ausgabe', 'Mobilität'),
  R(/booking\.com|hotel|airbnb|swamp motel/, 'ausgabe', 'Reisen'),
  R(/restaurant|terrazza|gastr|pizzeria|mcdonald|burger king|just eat|too good to go|lieferando/, 'ausgabe', 'Essen gehen'),
  R(/hair|friseur|haarmmoudi/, 'ausgabe', 'Friseur & Pflege'),
  R(/premium plan fee|abo-gebühr|top-up-gebühr|additional card fee|kontoführung/, 'ausgabe', 'Bankgebühren'),
  R(/mediamarkt|hagebau|obi\b|hornbach|bauhaus/, 'ausgabe', 'Haus: Anschaffungen & Renovierung'),
  R(/mueller st|müller st|tedi|nkd|kik|deichmann|pagro/, 'ausgabe', 'Drogerie, Kleidung & Haushalt'),
  R(/raiba|cash at|psa oenb|psa payment|bargeldauszahlung|geldautomat|bankomat|volksbank niederösterr/, 'ausgabe', 'Bargeld'),
  R(/mb:f/, 'ausgabe', 'Unklar: MB:f-Überweisungen'),
  R(/nathalie galla/, 'ausgabe', 'Unklar: Nathalie Galla (Miete?)'),
];

/** Kategorien des Rechenkerns auf die Jahres-Kategorien abbilden. */
const MAP: Record<string, string> = {
  'Lebensmittel & Drogerie': 'Lebensmittel & Drogerie', Tanken: 'Mobilität', Hund: 'Hund', Kleidung: 'Drogerie, Kleidung & Haushalt',
  Zigaretten: 'Zigaretten', Roblox: 'Kinder & Games', 'Unternehmungen mit Finn': 'Freizeit & Unternehmungen', Bargeld: 'Bargeld',
  'Freizeit & Kleinkram': 'Freizeit & Unternehmungen', 'Anschaffungen Haus & Renovierung': 'Haus: Anschaffungen & Renovierung',
  Abos: 'Abos privat', Gesundheit: 'Gesundheit', SaaS: 'Firma: Software, Geräte & Internet', Schulden: 'Schulden & Raten',
  'An Alex': 'An Alex', Tristan: 'Tristan', Finn: 'Kinder & Games',
};

export function classifyForYear(tx: { amount: number; counterparty: string | null; remittance: string | null; date: string }): YearClass {
  const c = classifyForYearRaw(tx);
  return { ...c, category: canonicalCategory(c.category, c) };
}

function classifyForYearRaw(tx: { amount: number; counterparty: string | null; remittance: string | null; date: string }): YearClass {
  const text = `${tx.counterparty || ''} ${tx.remittance || ''}`.toLowerCase();
  if (/familienbeihilfe/.test(text)) return { group: 'einnahme', category: 'Familienbeihilfe', area: 'privat', project: null };
  if (/fa österreich|fa oesterreich|finanzamt/.test(text) && tx.amount > 0) return { group: 'einnahme', category: 'Steuer-Rückzahlung', area: 'privat', project: null };
  if (/eleven ?labs inc/.test(text) && tx.amount > 0) return { group: 'einnahme', category: 'Firma: ElevenLabs Voices', area: 'firma', project: 'ElevenLabs Voices' };
  if (/apple inc|developer proceeds|google payment|corsair|elgato marketplace/.test(text) && tx.amount > 0) return { group: 'einnahme', category: 'Firma: HypeRate (Apps)', area: 'firma', project: 'HypeRate' };

  const rule = RULES.find((r) => r.re.test(text));
  if (rule) {
    // Käufe bei willhaben sind Ausgaben
    if (rule.category === 'Verkäufe (willhaben)' && tx.amount < 0) return { group: 'ausgabe', category: 'Haus: Anschaffungen & Renovierung', area: 'privat', project: null };
    if (rule.group === 'einnahme' && tx.amount < 0) return { group: 'ausgabe', category: rule.category, area: rule.area, project: rule.project };
    return { group: rule.group, category: rule.category, area: rule.area, project: rule.project };
  }
  const c = classifyRaw({ external_key: '', booking_date: tx.date, amount: tx.amount, currency: 'EUR', counterparty: tx.counterparty, remittance: tx.remittance, status: 'BOOK' }, { rules: [], planned: [] });
  if (c) {
    if (c.kind === 'transfer' || c.category === 'Cashback') return { group: 'transfer', category: 'Umbuchung', area: 'privat', project: null };
    if (c.kind === 'income' && tx.amount > 0) return { group: 'einnahme', category: c.project ? `Firma: ${c.project}` : c.category || 'Sonstige Einnahmen', area: c.project || c.ring === 'firma' ? 'firma' : 'privat', project: c.project || null };
    return { group: 'ausgabe', category: MAP[c.category || ''] || c.category || 'Sonstiges', area: c.ring === 'firma' ? 'firma' : 'privat', project: c.project || null };
  }
  return tx.amount > 0
    ? { group: 'einnahme', category: 'Sonstige Einnahmen', area: 'privat', project: null }
    : { group: 'ausgabe', category: 'Sonstiges', area: 'privat', project: null };
}

/** Eindeutiger Schlüssel einer Buchung (für Import ohne Doppelungen). */
export const historyKey = (r: { account: string; date: string; amount: number; counterparty: string | null; remittance: string | null }, seq: number) =>
  [r.account, r.date, r.amount.toFixed(2), (r.counterparty || '').toLowerCase().trim(), (r.remittance || '').toLowerCase().trim().slice(0, 80), seq].join('|');

/** CSV im Format von MoneyMoney / N26 / Revolut-Export (Semikolon, deutsches Datum und Komma). */
export function parseStatementCsv(text: string): { date: string; amount: number; counterparty: string | null; remittance: string | null; account: string | null }[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const split = (line: string) => {
    const out: string[] = [];
    let cur = '';
    let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; } else if (ch === ';' && !q) { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur);
    return out;
  };
  const head = split(lines[0]).map((h) => h.trim().toLowerCase());
  const idx = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const iDate = idx('datum', 'buchungsdatum'), iName = idx('name', 'empfänger', 'zahlungsempfänger'), iRem = idx('verwendungszweck', 'beschreibung'),
    iAmt = idx('betrag', 'betrag (eur)'), iAcc = idx('konto');
  if (iDate < 0 || iAmt < 0) throw new Error('Spalten „Datum“ und „Betrag“ nicht gefunden.');
  const rows = [];
  for (const l of lines.slice(1)) {
    const c = split(l);
    const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec((c[iDate] || '').trim());
    const iso = m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : /^\d{4}-\d{2}-\d{2}/.test(c[iDate] || '') ? c[iDate].slice(0, 10) : null;
    const amount = Number((c[iAmt] || '').replace(/\s/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
    if (!iso || !Number.isFinite(amount) || amount === 0) continue;
    const rem = iRem >= 0 ? (c[iRem] || '').replace(/,?\s*Umsatzart:.*$/, '').trim() : '';
    // "Konto" ist in MoneyMoney-Exporten das Konto des Gegenübers (IBAN) – nur Kontonamen übernehmen
    const acc = iAcc >= 0 ? (c[iAcc] || '').trim() : '';
    const ownAccount = acc && !/^[A-Z]{2}\d{2}[A-Z0-9]{8,}$/.test(acc.replace(/\s/g, '')) && !/^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(acc) ? acc : null;
    rows.push({ date: iso, amount, counterparty: iName >= 0 ? (c[iName] || '').trim() || null : null, remittance: rem || null, account: ownAccount });
  }
  return rows;
}
