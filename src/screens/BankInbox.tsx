import { useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { assignBankTx } from '../app/bankClassify';
import { learnPattern } from '../core/bank';
import type { BankItem } from '../hooks/useBank';
import { Card, Divider, Dot, FieldLabel, RING_COLOR, RING_LABEL, Segmented, Sheet, Toggle } from '../ui/Glass';
import { dayNum, euro, monthShort } from '../ui/format';
import type { Ring } from '../types';

type Kind = 'budget' | 'expense' | 'income' | 'transfer';

/** "Nicht zugeordnet": Bankumsätze, die weder Regeln noch Claude einordnen konnten. Einmal zuordnen, die App lernt mit. */
export const BankInbox = () => {
  const f = useFinance();
  const [open, setOpen] = useState<BankItem | null>(null);
  const [kind, setKind] = useState<Kind>('budget');
  const [budgetId, setBudgetId] = useState('');
  const [category, setCategory] = useState('');
  const [ring, setRing] = useState<Ring>('kann');
  const [personId, setPersonId] = useState('');
  const [learn, setLearn] = useState(true);
  const [showAll, setShowAll] = useState(false);
  if (f.bank.inbox.length === 0) return null;
  const items = showAll ? f.bank.inbox : f.bank.inbox.slice(0, 4);
  const budgets = f.budgets.filter((b) => b.isActive);

  const pick = (i: BankItem) => {
    setKind(i.amount > 0 ? 'income' : 'budget');
    setBudgetId(budgets[0]?.id || '');
    setCategory('');
    setRing('kann');
    setPersonId('');
    setLearn(true);
    setOpen(i);
  };

  const save = async () => {
    if (!open) return;
    const budget = budgets.find((b) => b.id === budgetId);
    await assignBankTx(open, {
      kind_of: kind,
      budget_id: kind === 'budget' ? budgetId || null : null,
      category: kind === 'budget' ? budget?.name || null : kind === 'transfer' ? 'Umbuchung' : category.trim() || null,
      ring: kind === 'budget' ? budget?.ring || null : kind === 'expense' ? ring : null,
      person_id: kind === 'budget' ? budget?.personId || null : personId || null,
    }, { learn, familyId: f.family.userFamilyId });
    await f.bank.resolve(open.id, 'booked'); // aus der Liste nehmen (Status setzt assignBankTx)
    await f.bank.reload();
    setOpen(null);
  };

  const valid = kind === 'budget' ? !!budgetId : kind === 'transfer' || category.trim().length > 0;

  return (
    <Card className="rounded-[26px] overflow-hidden">
      <div className="px-4 pt-3.5 pb-1 flex items-center">
        <span className="text-[15px] font-bold flex-1">Nicht zugeordnet</span>
        <span className="text-xs text-ink-muted">{f.bank.inbox.length} von der Bank</span>
      </div>
      {items.map((i, idx) => (
        <div key={i.id}>
          {idx > 0 && <Divider inset={62} />}
          <div className="flex items-center gap-3 px-4 py-2.5">
            <div className="w-[34px] text-center flex-shrink-0">
              <div className="text-[17px] font-bold num">{dayNum(i.bookingDate)}</div>
              <div className="text-xs font-bold text-ink-muted">{monthShort(i.bookingDate)}</div>
            </div>
            <button type="button" onClick={() => pick(i)} className="flex-1 min-w-0 text-left min-h-[44px]">
              <div className="text-[15px] font-semibold truncate">{i.counterparty || i.remittance || 'Bankumsatz'}</div>
              <div className="text-xs text-ink-muted truncate">{i.counterparty && i.remittance ? i.remittance : 'Tippen zum Zuordnen'}</div>
            </button>
            <div className={`text-[15px] font-semibold num ${i.amount > 0 ? 'text-plus' : ''}`}>{i.amount > 0 ? '+' : '−'}{euro(Math.abs(i.amount))}</div>
            <button type="button" onClick={() => f.bank.resolve(i.id, 'ignored')} aria-label={`${i.counterparty || 'Umsatz'} ignorieren`}
              className="text-xs text-ink-muted px-2 min-h-[44px]">Ignorieren</button>
          </div>
        </div>
      ))}
      {f.bank.inbox.length > 4 && (
        <button type="button" onClick={() => setShowAll(!showAll)} className="w-full text-[14px] text-link font-semibold py-3 border-t border-white/[.08]">
          {showAll ? 'Weniger zeigen' : `Alle ${f.bank.inbox.length} zeigen`}
        </button>
      )}

      <Sheet open={!!open} onClose={() => setOpen(null)} title="Zuordnen"
        actions={<button type="button" disabled={!valid} onClick={save} className="text-link font-bold text-[16px] min-h-[44px] disabled:opacity-40">Sichern</button>}>
        {open && (
          <>
            <div className="text-center">
              <div className="text-[28px] font-extrabold num">{open.amount > 0 ? '+' : '−'}{euro(Math.abs(open.amount))}</div>
              <div className="text-[14px] text-ink-muted">{open.counterparty || open.remittance} · {dayNum(open.bookingDate)}. {monthShort(open.bookingDate)}</div>
            </div>
            <Segmented label="Was ist das?" value={kind} onChange={setKind}
              options={[{ value: 'budget', label: 'Budget' }, { value: 'expense', label: 'Ausgabe' }, { value: 'income', label: 'Einnahme' }, { value: 'transfer', label: 'Umbuchung' }]} />
            {kind === 'budget' && (
              <label><FieldLabel>Welches Budget?</FieldLabel>
                <select className="field" value={budgetId} onChange={(e) => setBudgetId(e.target.value)}>
                  {budgets.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select></label>
            )}
            {(kind === 'expense' || kind === 'income') && (
              <>
                <label><FieldLabel>Kategorie</FieldLabel>
                  <input className="field" value={category} placeholder={kind === 'income' ? 'z. B. Umsatz Klickwerk' : 'z. B. Auto-Reparatur'} onChange={(e) => setCategory(e.target.value)} /></label>
                {kind === 'expense' && (
                  <div><FieldLabel>Welcher Ring?</FieldLabel>
                    <Segmented label="Ring" value={ring} onChange={setRing}
                      options={(['muss', 'kann', 'firma'] as Ring[]).map((r) => ({ value: r, label: <><Dot color={RING_COLOR[r]} />{RING_LABEL[r]}</> }))} /></div>
                )}
                {f.people.people.length > 0 && (
                  <label><FieldLabel>Für wen / Bereich</FieldLabel>
                    <select className="field" value={personId} onChange={(e) => setPersonId(e.target.value)}>
                      <option value="">Haushalt allgemein</option>
                      {f.people.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select></label>
                )}
              </>
            )}
            {kind === 'transfer' && <div className="text-[13px] text-ink-muted mx-1">Geld zwischen euren eigenen Konten. Zählt nicht als Ausgabe.</div>}
            <div className="flex items-center gap-3 mx-1">
              <span className="flex-1 text-[14px]">Künftige Umsätze von „{learnPattern(open)}“ genauso zuordnen</span>
              <Toggle label="Regel merken" checked={learn} onChange={setLearn} />
            </div>
          </>
        )}
      </Sheet>
    </Card>
  );
};
