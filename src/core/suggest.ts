/**
 * Die Kostenliste pflegt sich selbst: wiederkehrende Bankbuchungen ohne Posten werden als Vorschlag erkannt.
 */
export interface SuggestRow { date: string; amount: number; counterparty: string | null; category: string | null; matchedId: string | null; kindOf: string | null; budgetId: string | null }
export interface RecurringCandidate { name: string; amount: number; estimated: boolean; months: number; lastDate: string; category: string | null; income: boolean }

const norm = (s: string) => s.toLowerCase().replace(/[^a-zäöüß ]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').slice(0, 2).join(' ');

export function recurringCandidates(rows: SuggestRow[], planTitles: string[]): RecurringCandidate[] {
  const groups = new Map<string, SuggestRow[]>();
  for (const r of rows) {
    if (!r.counterparty || r.matchedId || r.kindOf === 'transfer' || r.kindOf === 'budget' || r.budgetId) continue;
    const k = `${norm(r.counterparty)}|${r.amount > 0 ? '+' : '-'}`;
    if (k.length < 4) continue;
    groups.set(k, [...(groups.get(k) || []), r]);
  }
  const plans = planTitles.map((t) => t.toLowerCase());
  const out: RecurringCandidate[] = [];
  for (const [k, rs] of groups) {
    const months = new Set(rs.map((r) => r.date.slice(0, 7)));
    if (months.size < 2) continue;
    const amounts = rs.map((r) => Math.abs(r.amount));
    const avg = amounts.reduce((s, v) => s + v, 0) / amounts.length;
    const spread = Math.max(...amounts.map((a) => Math.abs(a - avg) / avg));
    if (spread > 0.15 || avg < 3) continue;
    const name = k.split('|')[0];
    if (plans.some((p) => name.split(' ').some((w) => w.length >= 3 && p.includes(w)))) continue;
    const last = rs.map((r) => r.date).sort().at(-1)!;
    out.push({ name: rs[0].counterparty!, amount: Math.round(avg * 100) / 100, estimated: spread > 0.02, months: months.size, lastDate: last, category: rs[0].category, income: rs[0].amount > 0 });
  }
  return out.sort((a, b) => b.amount - a.amount);
}
