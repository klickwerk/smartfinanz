/**
 * Monatsabschluss: ab dem 25. für den laufenden Monat, bis zum 7. für den Vormonat.
 * Sagt konkret, was zu überweisen und zu erledigen ist.
 */
export interface ClosingInput {
  month: string;
  firmaIncome: number;
  reserveRate: number;
  reservePerMonth: number;
  unreviewed: number;
  budgetsLeft: number;
}

export interface ClosingStep {
  id: 'steuer' | 'ruecklagen' | 'pruefen' | 'polster' | 'staende';
  title: string;
  detail: string;
  amount?: number;
  href?: string;
  auto?: boolean; // erledigt sich von selbst (z. B. nichts mehr zu prüfen)
}

export function closingMonth(today: Date): string | null {
  const d = today.getDate();
  const k = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, '0')}`;
  if (d >= 25) return k(today.getFullYear(), today.getMonth());
  if (d <= 7) { const p = new Date(today.getFullYear(), today.getMonth() - 1, 1); return k(p.getFullYear(), p.getMonth()); }
  return null;
}

const round10 = (n: number) => Math.ceil(n / 10) * 10;
const eur = (n: number) => `${Math.round(n).toLocaleString('de-AT')} €`;

export function closingSteps(i: ClosingInput): ClosingStep[] {
  const steps: ClosingStep[] = [];
  const tax = Math.round(i.firmaIncome * i.reserveRate);
  if (tax > 0) steps.push({ id: 'steuer', title: `${eur(tax)} in den Steuer-Topf`, amount: tax, detail: `${Math.round(i.reserveRate * 100)} % von ${eur(i.firmaIncome)} Firmeneinnahmen in diesem Monat (Revolut Pro → Pocket „Steuer & SVS“).` });
  if (i.reservePerMonth > 0) steps.push({ id: 'ruecklagen', title: `${eur(round10(i.reservePerMonth))} in den Rücklagen-Topf`, amount: round10(i.reservePerMonth), detail: 'Für Holz, Versicherungen, Reifen & Co., damit die großen Brocken nicht weh tun.' });
  steps.push({ id: 'pruefen', title: i.unreviewed > 0 ? `${i.unreviewed} Buchungen prüfen` : 'Buchungen geprüft', detail: 'Kurz durchsehen, ob alles richtig zugeordnet ist.', href: '#/pruefen', auto: i.unreviewed === 0 });
  if (i.budgetsLeft >= 20) steps.push({ id: 'polster', title: `${eur(i.budgetsLeft)} Budget übrig`, amount: i.budgetsLeft, detail: 'Was übrig bleibt, gern ins Polster schieben. Das bringt euch der Autonomie näher.' });
  steps.push({ id: 'staende', title: 'Stände eintragen', detail: 'Steuer-Topf, Rücklagen-Topf und Polster im Profil aktualisieren.', href: '#/profil' });
  return steps;
}
