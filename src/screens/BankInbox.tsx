import { useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import type { BankItem } from '../hooks/useBank';
import { Card, Divider } from '../ui/Glass';
import { dayNum, euro, monthShort } from '../ui/format';
import { AssignSheet } from './AssignSheet';

/** "Nicht zugeordnet": Bankumsätze, die weder Regeln noch Claude einordnen konnten. Einmal zuordnen, die App lernt mit. */
export const BankInbox = () => {
  const f = useFinance();
  const [open, setOpen] = useState<BankItem | null>(null);
  const [showAll, setShowAll] = useState(false);
  if (f.bank.inbox.length === 0) return null;
  const items = showAll ? f.bank.inbox : f.bank.inbox.slice(0, 4);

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
            <button type="button" onClick={() => setOpen(i)} className="flex-1 min-w-0 text-left min-h-[44px]">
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
      <AssignSheet target={open} onClose={() => setOpen(null)} />
    </Card>
  );
};
