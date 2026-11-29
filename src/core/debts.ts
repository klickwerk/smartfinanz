/**
 * Schulden & Raten: was ist noch offen, wann ist es vorbei, was kostet es?
 */
export interface Debt {
  id: string;
  name: string;
  creditor: string | null;
  reference: string | null;
  monthlyRate: number;
  firstDate: string | null; // erste Rate
  endDate: string | null; // letzte Rate
  finalRate: number | null; // abweichende Schlussrate
  balance: number | null; // offener Saldo (bei Konten ohne festen Plan)
  monthlyCost: number | null; // Zinsen + Gebühren pro Monat
}

export interface DebtStatus {
  paid: number; // Raten bisher
  remaining: number; // Raten noch
  remainingAmount: number;
  progress: number; // 0..1
  endDate: string | null;
}

const months = (a: string, b: string) => {
  const [ya, ma] = a.split('-').map(Number);
  const [yb, mb] = b.split('-').map(Number);
  return (yb - ya) * 12 + (mb - ma);
};
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Ratenplan mit fester Laufzeit: offene Raten ab diesem Monat (eine Rate pro Monat, die letzte ggf. abweichend). */
export function debtStatus(d: Debt, today: Date): DebtStatus {
  if (d.firstDate && d.endDate) {
    const total = months(d.firstDate, d.endDate) + 1;
    const thisMonth = iso(new Date(today.getFullYear(), today.getMonth(), 1));
    const paid = Math.min(total, Math.max(0, months(d.firstDate, thisMonth)));
    const remaining = total - paid;
    const final = d.finalRate ?? d.monthlyRate;
    const remainingAmount = remaining <= 0 ? 0 : (remaining - 1) * d.monthlyRate + final;
    return { paid, remaining, remainingAmount: Math.round(remainingAmount * 100) / 100, progress: total ? paid / total : 0, endDate: d.endDate };
  }
  // Offenes Konto ohne festen Plan (z. B. Ratenkauf): Laufzeit aus Saldo, Rate und Monatskosten
  const p = payoff(d.balance ?? 0, d.monthlyRate, d.monthlyCost ?? 0);
  const end = p.months === null ? null : iso(new Date(today.getFullYear(), today.getMonth() + p.months, 1));
  return { paid: 0, remaining: p.months ?? Infinity, remainingAmount: p.total ?? Infinity, progress: 0, endDate: end };
}

/**
 * Tilgung bei Kosten proportional zum Saldo (Zinsen und Zahlschutz in % vom Saldo).
 * Liefert Monate bis null und die Summe aller Zahlungen; null, wenn die Rate die Kosten nicht deckt.
 */
export function payoff(balance: number, payment: number, monthlyCost: number): { months: number | null; total: number | null; costs: number | null } {
  if (balance <= 0) return { months: 0, total: 0, costs: 0 };
  const r = monthlyCost / balance; // Kostensatz pro Monat
  if (payment <= balance * r) return { months: null, total: null, costs: null };
  let b = balance;
  let n = 0;
  let total = 0;
  while (b > 0.005 && n < 600) {
    b += b * r;
    const pay = Math.min(payment, b);
    b -= pay;
    total += pay;
    n++;
  }
  return { months: n, total: Math.round(total * 100) / 100, costs: Math.round((total - balance) * 100) / 100 };
}
