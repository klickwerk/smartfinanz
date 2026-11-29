import { useEffect, useMemo, useState } from 'react';
import { timesPerYear } from '../core/recurrence';
import type { Transaction } from '../types';
import { supabase } from '../lib/supabaseClient';
import { useFinance } from '../app/FinanceContext';
import { bankCutoff } from '../app/historyImport';
import { findCategory } from '../core/categories';
import { personSummaries, type PersonRow } from '../core/persons';
import { Card } from '../ui/Glass';
import { IconChevronRight } from '../ui/icons';
import { dayNum, euro, initials, monthShort } from '../ui/format';

const perMonthOf = (t: Transaction) => (Math.abs(t.amount) * timesPerYear(t)) / 12;

/** Monat → Pro Person: echte Ausgaben je Person (auch aus Budgets), Schnitt davor und Plan. */
export const PersonenCard = ({ monthKey }: { monthKey: string }) => {
  const f = useFinance();
  const [rows, setRows] = useState<PersonRow[] | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);

  useEffect(() => {
    const [y, m] = monthKey.split('-').map(Number);
    const start = new Date(y, m - 4, 1);
    const startIso = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-01`;
    const end = new Date(y, m, 1);
    const endIso = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-01`;
    setRows(null);
    Promise.all([
      supabase.from('bank_transactions').select('id, booking_date, amount, person_id, category, counterparty, kind_of, review_state')
        .not('person_id', 'is', null).gte('booking_date', startIso).lt('booking_date', endIso).limit(3000),
      bankCutoff(),
    ]).then(([{ data }, cutoff]) => {
      setFrom(cutoff);
      setRows((data || []).filter((r: any) => r.kind_of !== 'transfer' && r.review_state !== 'ignored')
        .map((r: any) => ({ id: r.id, date: r.booking_date, amount: Number(r.amount), personId: r.person_id, category: r.category, counterparty: r.counterparty })));
    }).catch(() => setRows([]));
  }, [monthKey]);

  const people = useMemo(() => f.people.people.filter((p) => p.kind !== 'firma'), [f.people.people]);
  const plans = useMemo(() => [
    ...f.tx.allTransactions.filter((t) => !t.generatedFrom && !t.isBudgetTransaction && t.type === 'expense' && t.personId && t.recurrence && t.recurrence !== 'none')
      .map((t) => ({ personId: t.personId!, perMonth: perMonthOf(t) })),
    ...f.budgets.filter((b) => b.isActive && b.personId).map((b) => ({ personId: b.personId!, perMonth: b.budgetedAmount })),
  ], [f.tx.allTransactions, f.budgets]);
  const list = useMemo(() => (rows ? personSummaries(rows, plans, people.map((p) => p.id), monthKey, from) : []), [rows, plans, people, monthKey, from]);
  const max = Math.max(1, ...list.map((s) => Math.max(s.spent, s.planned)));
  const name = (id: string) => people.find((p) => p.id === id)?.name || '–';
  const isFuture = monthKey > new Date().toISOString().slice(0, 7);

  if (people.length === 0 || isFuture) return null;
  return (
    <Card className="overflow-hidden">
      <div className="px-4 pt-3.5 pb-1">
        <div className="text-[16px] font-bold">Pro Person</div>
        <div className="text-[13px] text-ink-muted">Was wirklich ausgegeben wurde, auch aus Budgets („Für wen“ beim Zuordnen).</div>
      </div>
      {rows === null && <div className="mx-4 my-3 h-[120px] skeleton rounded-2xl" />}
      {rows !== null && list.map((s) => {
        const isOpen = open === s.personId;
        const delta = s.avg3 === null ? null : s.spent - s.avg3;
        return (
          <div key={s.personId} className="border-t border-white/[.08]">
            <button type="button" onClick={() => { setOpen(isOpen ? null : s.personId); setAll(false); }} aria-expanded={isOpen}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-left min-h-[56px]">
              <span className="w-9 h-9 rounded-full bg-white/[.12] flex items-center justify-center text-xs font-bold flex-shrink-0">{initials(name(s.personId))}</span>
              <span className="flex-1 min-w-0 flex flex-col gap-1">
                <span className="flex items-baseline gap-2">
                  <span className="text-[15px] font-semibold flex-1 truncate">{name(s.personId)}</span>
                  <span className="text-[15px] font-bold num">{euro(s.spent)}</span>
                </span>
                <span className="relative h-1.5 rounded-full bg-white/[.08] overflow-hidden" aria-hidden>
                  {s.planned > 0 && <span className="absolute inset-y-0 left-0 rounded-full bg-white/15" style={{ width: `${(s.planned / max) * 100}%` }} />}
                  <span className="absolute inset-y-0 left-0 rounded-full bg-[#9B87F5]" style={{ width: `${(s.spent / max) * 100}%` }} />
                </span>
                <span className="text-xs text-ink-muted num">
                  {s.avg3 !== null ? <>Ø davor {euro(s.avg3)}{delta !== null && Math.abs(delta) >= 1 && <span className={delta > 0 ? 'text-firma-light' : 'text-plus'}> ({delta > 0 ? '+' : '−'}{euro(Math.abs(delta))})</span>}</> : 'noch kein Vergleich'}
                  {s.planned > 0 && <> · Plan {euro(s.planned)}/Monat</>}
                </span>
              </span>
              <IconChevronRight className={`text-ink-faint transition-transform ${isOpen ? 'rotate-90' : ''}`} />
            </button>
            {isOpen && (
              <div className="px-4 pb-3 flex flex-col gap-2">
                {s.categories.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {s.categories.map((c) => (
                      <span key={c.category} className="px-2.5 py-1 rounded-full bg-white/[.08] text-[12px] font-semibold num">{findCategory(c.category)?.emoji || '🏷️'} {c.category} {euro(c.total)}</span>
                    ))}
                  </div>
                )}
                {(all ? s.rows : s.rows.slice(0, 8)).map((r) => (
                  <div key={r.id} className="flex items-center gap-3 text-[14px]">
                    <span className="text-xs text-ink-muted w-[52px] num">{dayNum(r.date)}. {monthShort(r.date)}</span>
                    <span className="flex-1 min-w-0 truncate">{r.counterparty || r.category}</span>
                    <span className="num font-semibold">−{euro(Math.abs(r.amount))}</span>
                  </div>
                ))}
                {s.rows.length > 8 && <button type="button" onClick={() => setAll(!all)} className="text-link text-[13px] font-semibold self-start min-h-[36px]">{all ? 'Weniger' : `Alle ${s.rows.length} zeigen`}</button>}
                {s.rows.length === 0 && <div className="text-[13px] text-ink-muted">In diesem Monat noch nichts für {name(s.personId)} zugeordnet.</div>}
              </div>
            )}
          </div>
        );
      })}
      <div className="px-4 py-2.5 border-t border-white/[.08] text-[12px] text-ink-muted">Lila: ausgegeben. Grau: fester Plan pro Monat (Fixkosten und Budgets der Person). Gilt ab der Bankanbindung.</div>
    </Card>
  );
};
