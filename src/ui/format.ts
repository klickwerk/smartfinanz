// Zahlen und Daten im österreichischen Format: "1.840 €", "28. Nov"
// de-DE für Tausenderpunkte ("1.840 €"), wie im Design; de-AT nutzt ein schmales Leerzeichen
const eur0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const eur2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Betrag ohne Vorzeichen, ganze Euro ab 100 €, sonst mit Cent wenn nötig. */
export const euro = (value: number, opts: { cents?: boolean } = {}) => {
  const v = Math.abs(value);
  const useCents = opts.cents ?? (v < 100 && v % 1 !== 0);
  return `${(useCents ? eur2 : eur0).format(v)} €`;
};

/** Mit Vorzeichen, typografisches Minus: "−950 €", "+160 €". */
export const signedEuro = (value: number) => `${value < 0 ? '−' : '+'}${euro(value)}`;

const parse = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`);

export const dayNum = (iso: string) => parse(iso).getDate();
export const monthShort = (iso: string) =>
  parse(iso).toLocaleDateString('de-AT', { month: 'short' }).replace('.', '');
export const monthLong = (d: Date) => d.toLocaleDateString('de-AT', { month: 'long' });
export const monthYear = (d: Date) => d.toLocaleDateString('de-AT', { month: 'long', year: 'numeric' });
export const longDate = (iso: string) => parse(iso).toLocaleDateString('de-AT', { day: 'numeric', month: 'long' });
export const todayLabel = (d: Date) =>
  d.toLocaleDateString('de-AT', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '').replace(',', ',');

export const initials = (name: string) =>
  name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('') || '?';

/** "2.400,50" / "2400.5" / "62" → Zahl; NaN wenn leer oder ungültig. */
export const parseEuro = (input: string): number => {
  const s = input.trim().replace(/\s|€/g, '');
  if (!s) return NaN;
  const normalized = s.includes(',')
    ? s.replace(/\./g, '').replace(',', '.')
    : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s;
  return Number(normalized);
};
