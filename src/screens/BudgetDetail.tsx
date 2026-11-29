import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useFinance } from '../app/FinanceContext';
import { monthKey } from '../core/forecast';
import { Card, Segmented, Sheet } from '../ui/Glass';
import { dayNum, euro, monthShort } from '../ui/format';
import type { Budget } from '../types';
import { AssignSheet, type AssignTarget } from './AssignSheet';

const BY: Record<string, string> = { regel: 'automatisch', gelernt: 'gelernte Regel', du: 'von dir', claude: 'von Claude' };

/** Budget → alle Bankbuchungen des Monats, jede einzeln umhängbar. */
export const BudgetDetail = ({ budget, onClose, onEdit }: { budget: Budget | null; onClose: () => void; onEdit?: (b: Budget) => void }) => {
  const f = useFinance();
  const [offset, setOffset] = useState<'0' | '1'>('0');
  const [rows, setRows] = useState<(AssignTarget & { by: string | null })[]>([]);
  const [target, setTarget] = useState<AssignTarget | null>(null);
  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() - Number(offset), 1);
  const key = monthKey(month);

  const load = useCallback(async () => {
    if (!budget) return;
    const end = new Date(month.getFullYear(), month.getMonth() + 1, 1);
    const { data } = await supabase.from('bank_transactions')
      .select('id, booking_date, amount, counterparty, remittance, kind_of, budget_id, category, ring, person_id, classified_by')
      .eq('budget_id', budget.id).gte('booking_date', `${key}-01`).lt('booking_date', `${monthKey(end)}-01`)
      .order('booking_date', { ascending: false });
    setRows((data || []).map((r: any) => ({
      id: r.id, bookingDate: r.booking_date, amount: Number(r.amount), counterparty: r.counterparty, remittance: r.remittance,
      kind: r.kind_of, budgetId: r.budget_id, category: r.category, ring: r.ring, personId: r.person_id, by: r.classified_by,
    })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [budget?.id, key]);
  useEffect(() => { load(); }, [load]);

  if (!budget) return null;
  const total = rows.reduce((s, r) => s - r.amount, 0);

  return (
    <>
      <Sheet open={!!budget && !target} onClose={onClose} title={budget.name}
        actions={onEdit ? <button type="button" onClick={() => onEdit(budget)} className="text-link font-bold text-[16px] min-h-[44px]">Bearbeiten</button> : undefined}>
        <Segmented label="Monat" value={offset} onChange={setOffset}
          options={[{ value: '0', label: now.toLocaleDateString('de-AT', { month: 'long' }) }, { value: '1', label: new Date(now.getFullYear(), now.getMonth() - 1, 1).toLocaleDateString('de-AT', { month: 'long' }) }]} />
        <div className="flex items-baseline justify-between mx-1">
          <span className="text-[15px] font-semibold">{rows.length} Buchungen</span>
          <span className={`text-[17px] font-bold num ${total > budget.budgetedAmount ? 'text-firma-light' : ''}`}>{euro(total)} von {euro(budget.budgetedAmount)}</span>
        </div>
        <Card className="overflow-hidden">
          {rows.length === 0 && <div className="p-4 text-sm text-ink-muted">Keine Bankbuchungen in diesem Monat.</div>}
          {rows.map((r, i) => (
            <button key={r.id} type="button" onClick={() => setTarget(r)}
              className={`w-full flex items-center gap-3 px-4 py-2.5 text-left min-h-[52px] ${i > 0 ? 'border-t border-white/[.08]' : ''}`}>
              <div className="w-[34px] text-center flex-shrink-0">
                <div className="text-[16px] font-bold num">{dayNum(r.bookingDate)}</div>
                <div className="text-xs font-bold text-ink-muted">{monthShort(r.bookingDate)}</div>
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[15px] font-semibold truncate">{r.counterparty || r.remittance || 'Bankumsatz'}</div>
                <div className="text-xs text-ink-muted">{BY[r.by || ''] || ''} · tippen zum Umhängen</div>
              </div>
              <div className={`text-[15px] font-semibold num ${r.amount > 0 ? 'text-plus' : ''}`}>{r.amount > 0 ? '+' : '−'}{euro(Math.abs(r.amount))}</div>
            </button>
          ))}
        </Card>
        <div className="text-[13px] text-ink-muted mx-1">Falsch einsortiert? Antippen und in ein anderes Budget oder eine Kategorie verschieben. Mit „Regel merken“ landet dieser Empfänger künftig gleich richtig.</div>
      </Sheet>
      <AssignSheet target={target} onClose={() => setTarget(null)} onSaved={() => { load(); f.bank.reload(); }} />
    </>
  );
};
