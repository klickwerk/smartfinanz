import { supabase } from '../lib/supabaseClient';
import { classify, learnPattern, resolveBudget, type BankKind, type BankTx, type LearnedRule } from '../core/bank';
import type { Budget, Transaction } from '../types';
import type { HouseholdPerson } from '../hooks/useHousehold';

export interface Assignment {
  kind_of: BankKind;
  budget_id?: string | null;
  category?: string | null;
  ring?: 'muss' | 'kann' | 'firma' | null;
  person_id?: string | null;
  project?: string | null;
}

/**
 * Ordnet alle offenen Bankumsätze automatisch ein (gelernte Regeln → Fixkosten → eingebaute Regeln).
 * Gleiche Zuordnungen werden gebündelt geschrieben. Was nicht passt, bleibt in "Neu von der Bank".
 */
export async function classifyOpen(ctx: { planned: Transaction[]; budgets: Budget[]; people: HouseholdPerson[] }): Promise<number> {
  const [fresh, rules] = await Promise.all([
    supabase.from('bank_transactions').select('id, external_key, booking_date, amount, currency, counterparty, remittance, status').eq('review_state', 'new').limit(1000),
    supabase.from('bank_rules').select('pattern, kind_of, budget_id, category, ring, person_id, project').order('created_at', { ascending: false }),
  ]);
  if (!fresh.data?.length) return 0;
  const learned = (rules.data || []) as LearnedRule[];
  const personId = (name?: string) => (name ? ctx.people.find((p) => p.name.toLowerCase() === name.toLowerCase())?.id ?? null : null);
  const groups = new Map<string, { patch: Record<string, unknown>; ids: string[] }>();

  for (const row of fresh.data) {
    const tx = { ...row, amount: Number(row.amount) } as BankTx;
    const c = classify(tx, { rules: learned, planned: ctx.planned });
    if (!c) continue;
    const rule = c.by === 'gelernt' ? learned.find((r) => `${tx.counterparty || ''} ${tx.remittance || ''}`.toLowerCase().includes(r.pattern.toLowerCase())) : undefined;
    const budgetId = c.budgetId || resolveBudget(c.budgetName, ctx.budgets) || null;
    const planned = c.transactionId ? ctx.planned.find((t) => t.id === c.transactionId) : undefined;
    const patch = {
      review_state: 'auto',
      kind_of: c.kind === 'budget' && !budgetId ? 'expense' : c.kind,
      budget_id: budgetId,
      matched_id: c.transactionId || null,
      category: c.category || null,
      ring: c.ring || null,
      person_id: rule?.person_id || planned?.personId || personId(c.personName),
      classified_by: c.by,
      project: c.project || planned?.project || (c.ring === 'firma' ? 'Klickwerk allgemein' : null),
    };
    const key = JSON.stringify(patch);
    const g = groups.get(key) || { patch, ids: [] };
    g.ids.push(row.id);
    groups.set(key, g);
  }
  let n = 0;
  for (const { patch, ids } of groups.values()) {
    for (let i = 0; i < ids.length; i += 100) {
      const { error } = await supabase.from('bank_transactions').update(patch).in('id', ids.slice(i, i + 100));
      if (error) console.error('Kontierung:', error.message);
      else n += Math.min(100, ids.length - i);
    }
  }
  return n;
}

/** Von Hand zuordnen; optional als Regel für künftige Umsätze desselben Empfängers merken. */
export async function assignBankTx(
  tx: { id: string; counterparty: string | null; remittance: string | null },
  a: Assignment,
  opts: { learn: boolean; familyId: string | null; by?: 'du' | 'claude' },
) {
  await supabase.from('bank_transactions').update({
    review_state: 'auto', kind_of: a.kind_of, budget_id: a.budget_id || null, category: a.category || null,
    ring: a.ring || null, person_id: a.person_id || null, classified_by: opts.by || 'du', project: a.project || null,
  }).eq('id', tx.id);
  const pattern = learnPattern(tx);
  if (opts.learn && pattern.length >= 3 && a.kind_of !== 'plan') {
    await supabase.from('bank_rules').insert({
      pattern, kind_of: a.kind_of, budget_id: a.budget_id || null, category: a.category || null,
      ring: a.ring || null, person_id: a.person_id || null, project: a.project || null, family_id: opts.familyId,
    });
    // Bisherige automatisch eingeordnete Umsätze desselben Empfängers ebenfalls umhängen
    if (tx.counterparty) {
      await supabase.from('bank_transactions').update({
        kind_of: a.kind_of, budget_id: a.budget_id || null, category: a.category || null,
        ring: a.ring || null, person_id: a.person_id || null, project: a.project || null, classified_by: 'gelernt',
      }).ilike('counterparty', `%${pattern.replace(/[%_]/g, '')}%`).in('classified_by', ['regel', 'gelernt']).neq('kind_of', 'plan');
    }
  }
}
