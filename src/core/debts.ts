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

export interface ExtraEffect {
  monthsBefore: number | null;
  monthsAfter: number | null;
  endBefore: string | null;
  endAfter: string | null;
  saved: number; // gesparte Kosten (bei Ratenkonten) bzw. 0 bei festen Vergleichen
  remainingAfter: number;
}

/**
 * "Was bringt eine Extrazahlung?" – einmalig extra (diesen Monat) und/oder dauerhaft mehr pro Monat.
 * Feste Pläne: die Restschuld sinkt, die Rate bleibt, das Ende rückt vor (Sondertilgung vorher mit dem Gläubiger klären).
 * Ratenkonten: Kosten sinken mit dem Saldo.
 */
export function extraPayment(d: Debt, today: Date, extraOnce: number, extraMonthly = 0): ExtraEffect {
  const at = (m: number | null) => (m === null ? null : iso(new Date(today.getFullYear(), today.getMonth() + m, 1)));
  if (d.firstDate && d.endDate) {
    const s = debtStatus(d, today);
    const rate = d.monthlyRate + extraMonthly;
    const before = s.remaining;
    const rest = Math.max(0, s.remainingAmount - extraOnce);
    const after = rate > 0 ? Math.ceil(rest / rate - 1e-9) : null;
    return { monthsBefore: before, monthsAfter: after, endBefore: at(before - 1), endAfter: after === null ? null : at(Math.max(0, after - 1)), saved: 0, remainingAfter: Math.round(rest * 100) / 100 };
  }
  const bal = d.balance ?? 0;
  const cost = d.monthlyCost ?? 0;
  const before = payoff(bal, d.monthlyRate, cost);
  const newBal = Math.max(0, bal - extraOnce);
  const after = payoff(newBal, d.monthlyRate + extraMonthly, bal > 0 ? cost * (newBal / bal) : 0);
  const saved = before.costs !== null && after.costs !== null ? Math.round((before.costs - after.costs) * 100) / 100 : 0;
  return { monthsBefore: before.months, monthsAfter: after.months, endBefore: at(before.months), endAfter: at(after.months), saved, remainingAfter: newBal };
}
