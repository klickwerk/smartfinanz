/**
 * Feste Kategorien: eine kurze, durchdachte Liste statt freier Texte.
 * Wer (Finn, Tristan, Loki …) steht im Feld "Für wen", das Projekt im Feld "Projekt" –
 * nicht in der Kategorie. Alte Namen werden über ALIAS auf die feste Liste abgebildet.
 */
export type CatGroup = 'einnahme' | 'ausgabe';
export type CatArea = 'privat' | 'firma';

export interface CategoryDef { name: string; group: CatGroup; area: CatArea; section: string; emoji: string }

const C = (section: string, group: CatGroup, area: CatArea, list: [string, string][]): CategoryDef[] =>
  list.map(([emoji, name]) => ({ name, group, area, section, emoji }));

export const CATEGORIES: CategoryDef[] = [
  ...C('Einnahmen', 'einnahme', 'privat', [['💶', 'Gehalt'], ['👶', 'Familienbeihilfe'], ['🏛️', 'Förderungen & AMS'], ['↩️', 'Steuer-Rückzahlung'], ['🏷️', 'Verkäufe'], ['➕', 'Sonstige Einnahmen']]),
  ...C('Einnahmen Firma', 'einnahme', 'firma', [['💼', 'Umsatz Klickwerk'], ['❤️', 'Umsatz HypeRate'], ['🎙️', 'Umsatz Voices'], ['➕', 'Sonstige Firmeneinnahmen']]),
  ...C('Wohnen & Haus', 'ausgabe', 'privat', [['🏠', 'Wohnen & Gemeinde'], ['🔥', 'Strom & Heizen'], ['🛠️', 'Haus & Renovierung']]),
  ...C('Alltag', 'ausgabe', 'privat', [['🛒', 'Lebensmittel & Drogerie'], ['👕', 'Kleidung'], ['💊', 'Gesundheit & Pflege'], ['📱', 'Handy & Internet'], ['🚗', 'Auto & Mobilität']]),
  ...C('Familie', 'ausgabe', 'privat', [['🧒', 'Kinder'], ['🐶', 'Hund'], ['🎁', 'Geschenke'], ['🤝', 'An Alex']]),
  ...C('Freizeit', 'ausgabe', 'privat', [['🍝', 'Essen gehen'], ['🎡', 'Freizeit & Unternehmungen'], ['✈️', 'Reisen'], ['📺', 'Abos & Streaming'], ['🚬', 'Zigaretten']]),
  ...C('Geld & Verträge', 'ausgabe', 'privat', [['🛡️', 'Versicherungen'], ['📉', 'Schulden & Raten'], ['🧾', 'Steuern & Behörden'], ['🏦', 'Bankgebühren'], ['💵', 'Bargeld'], ['🎓', 'Weiterbildung'], ['❔', 'Sonstiges']]),
  ...C('Firmenkosten', 'ausgabe', 'firma', [['💻', 'Software & SaaS'], ['🖥️', 'Hardware & Geräte'], ['🏥', 'SVS'], ['🏢', 'WKO & Beiträge'], ['🤝', 'Fremdleistungen'], ['📣', 'Werbung'], ['❔', 'Sonstige Firmenkosten']]),
];

const BY_NAME = new Map(CATEGORIES.map((c) => [c.name.toLowerCase(), c]));
export const findCategory = (name: string | null | undefined) => (name ? BY_NAME.get(name.toLowerCase()) : undefined);

/** Alte Namen → feste Liste. Einnahmen/Ausgaben-abhängige Fälle stehen in canonicalCategory. */
export const ALIAS: Record<string, string> = {
  'abos': 'Abos & Streaming', 'abos privat': 'Abos & Streaming',
  'ams & förderungen': 'Förderungen & AMS',
  'anschaffungen haus & renovierung': 'Haus & Renovierung', 'haus: anschaffungen & renovierung': 'Haus & Renovierung', 'haus': 'Haus & Renovierung',
  'haus: gemeinde, müll, orf': 'Wohnen & Gemeinde', 'wohnen': 'Wohnen & Gemeinde',
  'haus: handwerk, holz & ofen': 'Strom & Heizen', 'strom (evn)': 'Strom & Heizen', 'brennstoffe': 'Strom & Heizen',
  'auto': 'Auto & Mobilität', 'tanken': 'Auto & Mobilität', 'mobilität': 'Auto & Mobilität', 'transport': 'Auto & Mobilität',
  'drogerie, kleidung & haushalt': 'Lebensmittel & Drogerie',
  'gesundheit': 'Gesundheit & Pflege', 'friseur & pflege': 'Gesundheit & Pflege',
  'handy & internet privat': 'Handy & Internet',
  'finn': 'Kinder', 'tristan': 'Kinder', 'kinder & games': 'Kinder', 'roblox': 'Kinder', 'unternehmungen mit finn': 'Freizeit & Unternehmungen',
  'loki': 'Hund',
  'freizeit & kleinkram': 'Freizeit & Unternehmungen',
  'versicherung': 'Versicherungen', 'krankenversicherung (de)': 'Versicherungen',
  'gebühren': 'Bankgebühren', 'kontoführung': 'Bankgebühren',
  'schulden': 'Schulden & Raten', 'steuer': 'Steuern & Behörden',
  'careerfoundry': 'Weiterbildung',
  'gehalt fyrfeed': 'Gehalt', 'gehalt itworks': 'Gehalt', 'gehalt schaumstoff müller': 'Gehalt',
  'verkauf (willhaben)': 'Verkäufe', 'verkäufe (willhaben)': 'Verkäufe', 'cashback': 'Sonstige Einnahmen',
  'firma: elevenlabs voices': 'Umsatz Voices', 'firma: hyperate (apps)': 'Umsatz HypeRate', 'firma: hyperate': 'Umsatz HypeRate', 'freelance': 'Umsatz Klickwerk',
  'firma: software, geräte & internet': 'Software & SaaS', 'saas': 'Software & SaaS', 'hardware': 'Hardware & Geräte',
  'firma: svs': 'SVS', 'firma: wko': 'WKO & Beiträge', 'firma: weitergabe an alex (procon-projekt)': 'Fremdleistungen',
};

/** Ist das eine erlaubte Feinaufteilung von Firmeneinnahmen (z. B. „Voice Lauren“, „Umsatz HypeRate (Apple)“)? */
const FIRM_DETAIL = /^(voice |umsatz )/i;

/**
 * Auf die feste Liste abbilden. Unbekanntes bleibt "Sonstiges" bzw. "Sonstige Einnahmen",
 * "Unklar: …" und "Umbuchung" bleiben, wie sie sind.
 */
export function canonicalCategory(raw: string | null | undefined, ctx: { group: 'einnahme' | 'ausgabe' | 'transfer'; area: CatArea; project?: string | null }): string {
  const name = (raw || '').trim();
  if (ctx.group === 'transfer' || name === 'Umbuchung') return 'Umbuchung';
  if (/^unklar/i.test(name)) return name;
  const low = name.toLowerCase();
  if (findCategory(name)) return findCategory(name)!.name;
  if (ALIAS[low] && findCategory(ALIAS[low])!.group === ctx.group) return ALIAS[low];
  if (ctx.group === 'einnahme') {
    if (FIRM_DETAIL.test(name)) return name;
    if (ctx.area === 'firma' || low.startsWith('firma') || low === 'klickwerk' || low === 'kunden & plattformen') {
      const p = `${ctx.project || ''} ${name}`.toLowerCase();
      if (/hyperate/.test(p)) return 'Umsatz HypeRate';
      if (/eleven|voice/.test(p)) return 'Umsatz Voices';
      if (/klickwerk|kunden/.test(p)) return 'Umsatz Klickwerk';
      return 'Sonstige Firmeneinnahmen';
    }
    return 'Sonstige Einnahmen';
  }
  if (ctx.area === 'firma' || low.startsWith('firma') || low === 'klickwerk' || low === 'kunden & plattformen') {
    if (/svs/.test(low)) return 'SVS';
    if (/wko/.test(low)) return 'WKO & Beiträge';
    if (/hardware|gerät/.test(low)) return 'Hardware & Geräte';
    if (/software|saas|internet/.test(low)) return 'Software & SaaS';
    if (/werbung|ads|plattform/.test(low)) return 'Werbung';
    return 'Sonstige Firmenkosten';
  }
  if (low === 'sonstige einnahmen') return 'Sonstiges';
  return 'Sonstiges';
}

/** Auswahl für den Picker: passend zu Einnahme/Ausgabe, Firma zuerst, wenn es Firma ist. */
export function categoryOptions(group: CatGroup, area: CatArea): { section: string; items: CategoryDef[] }[] {
  const list = CATEGORIES.filter((c) => c.group === group);
  const sections: string[] = [];
  for (const c of list) if (!sections.includes(c.section)) sections.push(c.section);
  const firmFirst = area === 'firma';
  sections.sort((a, b) => {
    const fa = list.find((c) => c.section === a)!.area === 'firma';
    const fb = list.find((c) => c.section === b)!.area === 'firma';
    return firmFirst ? Number(fb) - Number(fa) : Number(fa) - Number(fb);
  });
  return sections.map((section) => ({ section, items: list.filter((c) => c.section === section) }));
}
