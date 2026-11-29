/**
 * Grobe Schätzung Einkommensteuer und SVS-Nachbemessung (Österreich) für Angestellte mit Nebengewerbe.
 * Keine Steuerberatung: Tarifgrenzen und Absetzbeträge gerundet, Sonderzahlungen (13./14.) bleiben außen vor,
 * weil sie über die Lohnverrechnung mit festen Sätzen versteuert sind.
 */
export interface TaxInput {
  employmentTaxable: number; // laufende Bezüge nach SV (Jahreslohnzettel KZ 245 ohne Sonderzahlungen)
  withheldTax: number; // einbehaltene Lohnsteuer laufend
  profit: number; // Gewinn aus der Selbständigkeit (nach SVS-Beiträgen)
  svsPaid: number; // im Jahr bezahlte SVS-Beiträge
  familienbonus: number; // Familienbonus Plus in Euro (z. B. 2.000 für ein Kind unter 18, ganz beantragt)
}

export interface TaxResult {
  profitFreibetrag: number;
  taxable: number;
  incomeTax: number; // Tarifsteuer
  credits: number; // Absetzbeträge inkl. Familienbonus
  taxDue: number; // Steuer nach Absetzbeträgen
  nachzahlung: number; // minus schon bezahlte Lohnsteuer (negativ = Gutschrift)
  svsBase: number;
  svsTotal: number; // SVS-Beiträge auf den echten Gewinn
  svsNachzahlung: number;
  total: number; // ESt-Nachzahlung + SVS-Nachzahlung
}

// Tarif 2026, gerundet (Grenze ab der der Satz gilt)
export const TARIF_2026: [number, number][] = [[0, 0], [13539, 0.2], [21992, 0.3], [36458, 0.4], [70365, 0.48], [104859, 0.5], [1_000_000, 0.55]];
const VERKEHRSABSETZBETRAG = 496;
const GEWINNFREIBETRAG = 0.15; // Grundfreibetrag bis 33.000 € Gewinn
const SVS_SATZ = 0.185 + 0.068 + 0.0153; // Pension, Kranken, Selbständigenvorsorge

export function tariff(income: number): number {
  let tax = 0;
  for (let i = 0; i < TARIF_2026.length; i++) {
    const [from, rate] = TARIF_2026[i];
    const to = i + 1 < TARIF_2026.length ? TARIF_2026[i + 1][0] : Infinity;
    if (income > from) tax += (Math.min(income, to) - from) * rate;
  }
  return tax;
}

export function estimateTax(x: TaxInput): TaxResult {
  const profitFreibetrag = Math.max(0, Math.min(x.profit, 33000)) * GEWINNFREIBETRAG;
  const taxable = Math.max(0, x.employmentTaxable + x.profit - profitFreibetrag);
  const incomeTax = tariff(taxable);
  const credits = (x.employmentTaxable > 0 ? VERKEHRSABSETZBETRAG : 0) + x.familienbonus;
  const taxDue = Math.max(0, incomeTax - credits);
  const nachzahlung = taxDue - x.withheldTax;
  const svsBase = Math.max(0, x.profit + x.svsPaid);
  const svsTotal = svsBase * SVS_SATZ;
  const svsNachzahlung = Math.max(0, svsTotal - x.svsPaid);
  const r = (n: number) => Math.round(n);
  return {
    profitFreibetrag: r(profitFreibetrag), taxable: r(taxable), incomeTax: r(incomeTax), credits: r(credits), taxDue: r(taxDue),
    nachzahlung: r(nachzahlung), svsBase: r(svsBase), svsTotal: r(svsTotal), svsNachzahlung: r(svsNachzahlung),
    total: r(Math.max(0, nachzahlung) + svsNachzahlung),
  };
}
