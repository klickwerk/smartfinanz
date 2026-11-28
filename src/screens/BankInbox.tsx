import { useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { suggestBooking } from '../core/bank';
import type { BankItem } from '../hooks/useBank';
import { Card, Divider, Dot, RING_COLOR, RING_LABEL, Segmented, Sheet, FieldLabel } from '../ui/Glass';
import { dayNum, euro, monthShort } from '../ui/format';
import type { Ring, Transaction } from '../types';

const toBankTx = (i: BankItem) => ({
  external_key: i.id, booking_date: i.bookingDate, amount: i.amount, currency: i.currency,
  counterparty: i.counterparty, remittance: i.remittance, status: 'BOOK',
});

/** Ring und Kategorie aus früheren Posten mit gleichem Namen ableiten. */
const learnFrom = (title: string, history: Transaction[]) => {
  const key = title.toLowerCase().split(/\s+/)[0] || '';
  const hit = key.length >= 3 ? history.find((t) => !t.isBudgetTransaction && t.title.toLowerCase().includes(key)) : undefined;
  return { ring: (hit?.ring as Ring) || 'kann', category: hit?.category || '' };
};

/** "Neu von der Bank": Umsätze, die zu keinem geplanten Posten passen. */
export const BankInbox = () => {
  const f = useFinance();
  const [open, setOpen] = useState<BankItem | null>(null);
  const [ring, setRing] = useState<Ring>('kann');
  const [title, setTitle] = useState('');
  const [showAll, setShowAll] = useState(false);
  if (f.bank.inbox.length === 0) return null;
  const items = showAll ? f.bank.inbox : f.bank.inbox.slice(0, 4);

  const pick = (i: BankItem) => {
    const s = suggestBooking(toBankTx(i));
    setTitle(s.title);
    setRing(learnFrom(s.title, f.tx.transactions).ring);
    setOpen(i);
  };

  const take = async () => {
    if (!open) return;
    const s = suggestBooking(toBankTx(open));
    const learned = learnFrom(s.title, f.tx.transactions);
    await f.tx.handleAddTransaction({
      title: title.trim() || s.title,
      amount: s.type === 'income' ? s.amount : -s.amount,
      category: learned.category || title.trim() || s.title,
      date: s.date,
      type: s.type,
      currency: open.currency,
      status: 'completed',
      completedDate: s.date,
      recurrence: 'none',
      ring: s.type === 'income' ? null : ring,
      kind: 'fix',
      familyId: f.family.userFamilyId,
      tags: ['Bank'],
      description: open.remittance || undefined,
    });
    await f.bank.resolve(open.id, 'booked');
    setOpen(null);
  };

  return (
    <Card className="rounded-[26px] overflow-hidden">
      <div className="px-4 pt-3.5 pb-1 flex items-center">
        <span className="text-[15px] font-bold flex-1">Neu von der Bank</span>
        <span className="text-xs text-ink-muted">{f.bank.inbox.length} offen</span>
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
              <div className="text-xs text-ink-muted truncate">{i.counterparty && i.remittance ? i.remittance : 'Tippen zum Übernehmen'}</div>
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

      <Sheet open={!!open} onClose={() => setOpen(null)} title="Übernehmen"
        actions={<button type="button" onClick={take} className="text-link font-bold text-[16px] min-h-[44px]">Sichern</button>}>
        {open && (
          <>
            <div className="text-[28px] font-extrabold num text-center">{open.amount > 0 ? '+' : '−'}{euro(Math.abs(open.amount))}</div>
            <label><FieldLabel>Name</FieldLabel>
              <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
            {open.amount < 0 && (
              <div><FieldLabel>Welcher Ring?</FieldLabel>
                <Segmented label="Ring" value={ring} onChange={setRing}
                  options={(['muss', 'kann', 'firma'] as Ring[]).map((r) => ({ value: r, label: <><Dot color={RING_COLOR[r]} />{RING_LABEL[r]}</> }))} /></div>
            )}
            {open.remittance && <div className="text-[13px] text-ink-muted mx-1">{open.remittance}</div>}
            <div className="text-[13px] text-ink-muted mx-1">Wird als bezahlter Posten am {dayNum(open.bookingDate)}. {monthShort(open.bookingDate)} gespeichert.</div>
          </>
        )}
      </Sheet>
    </Card>
  );
};
