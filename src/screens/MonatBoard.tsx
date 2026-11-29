import { useMemo, useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { monthBoard, type Column } from '../core/board';
import type { ForecastItem } from '../core/forecast';
import { Card, Dot, RING_COLOR, Segmented } from '../ui/Glass';
import { IconCheck } from '../ui/icons';
import { dayNum, euro, monthShort } from '../ui/format';
import type { Transaction } from '../types';

const COL: Record<Column, { title: string; empty: string; tone: string }> = {
  faellig: { title: 'Fällig', empty: 'Nichts fällig. 🎉', tone: 'text-firma-light' },
  kommt: { title: 'Kommt noch', empty: 'Für diesen Monat kommt nichts mehr.', tone: 'text-ink' },
  erledigt: { title: 'Erledigt', empty: 'Noch nichts abgehakt.', tone: 'text-plus' },
};

const ItemCard = ({ item, col, onOpen, onToggle, who }: { item: ForecastItem; col: Column; onOpen: (t: Transaction) => void; onToggle: (t: Transaction) => void; who?: string }) => {
  const income = item.type === 'income';
  const daysLate = col === 'faellig' && item.date ? Math.floor((Date.now() - Date.parse(`${item.date}T00:00:00`)) / 86400000) : 0;
  return (
    <div className={`rounded-[16px] border px-3 py-2.5 flex items-center gap-3 ${col === 'faellig' ? 'border-[rgba(246,207,122,.35)] bg-[rgba(246,207,122,.06)]' : 'border-white/[.10] bg-white/[.04]'}`}>
      <button type="button" onClick={() => onOpen(item.source)} className="flex-1 min-w-0 text-left min-h-[40px]">
        <div className={`text-[15px] font-semibold truncate ${col === 'erledigt' ? 'text-ink-muted' : ''}`}>{item.title}</div>
        <div className="text-xs text-ink-muted flex items-center gap-1.5 flex-wrap">
          {item.ring && <Dot color={RING_COLOR[item.ring]} size={7} />}
          <span>{item.date ? `${dayNum(item.date)}. ${monthShort(item.date)}` : 'ohne Datum'}</span>
          {who && <span>· {who}</span>}
          {col === 'faellig' && <span className="text-firma-light">· {income ? (daysLate > 0 ? `seit ${daysLate} T erwartet` : 'heute erwartet') : daysLate > 0 ? `seit ${daysLate} T fällig` : 'heute fällig'}</span>}
          {item.canWait && <span>· kann warten</span>}
        </div>
      </button>
      <span className={`text-[15px] font-bold num ${income ? 'text-plus' : ''}`}>{income ? '+' : '−'}{euro(item.amount)}</span>
      <button type="button" onClick={() => onToggle(item.source)}
        aria-label={col === 'erledigt' ? `${item.title} wieder öffnen` : income ? `${item.title} ist eingegangen` : `${item.title} bezahlt`}
        className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 border ${col === 'erledigt' ? 'bg-plus/90 border-plus text-black' : 'border-white/30 text-white/40 hover:text-white'}`}>
        <IconCheck size={16} />
      </button>
    </div>
  );
};

/** Monat → Zahlungen als Board: Fällig · Kommt noch · Erledigt. */
export const MonatBoard = ({ items, monthLabel, onEdit }: { items: ForecastItem[]; monthLabel: string; onEdit: (t: Transaction) => void }) => {
  const f = useFinance();
  const b = useMemo(() => monthBoard(items, new Date()), [items]);
  const [tab, setTab] = useState<Column>(() => (b.faellig.items.length ? 'faellig' : 'kommt'));
  const people = useMemo(() => new Map(f.people.people.map((p) => [p.id, p.name])), [f.people.people]);
  const toPay = b.faellig.out + b.kommt.out;
  const toCome = b.faellig.in + b.kommt.in;

  const column = (c: Column) => (
    <div className="flex flex-col gap-2">
      <div className="hidden desk:flex items-baseline gap-2 mx-1">
        <span className={`text-[15px] font-bold flex-1 ${COL[c].tone}`}>{COL[c].title} <span className="text-ink-muted font-semibold">{b[c].items.length}</span></span>
        <span className="text-[13px] text-ink-muted num">{b[c].out > 0 ? `−${euro(b[c].out)}` : ''}{b[c].in > 0 ? ` +${euro(b[c].in)}` : ''}</span>
      </div>
      {b[c].items.map((i) => <ItemCard key={i.id} item={i} col={c} onOpen={onEdit} onToggle={f.toggleDone} who={i.source.personId ? people.get(i.source.personId) : undefined} />)}
      {b[c].items.length === 0 && <div className="text-[13px] text-ink-muted mx-1 py-2">{COL[c].empty}</div>}
    </div>
  );

  return (
    <Card className="p-4 flex flex-col gap-3">
      <div>
        <div className="text-[16px] font-bold">Zahlungen im {monthLabel}</div>
        <div className="text-[14px] text-ink-muted num leading-relaxed">
          {toPay > 0 ? <>Noch zu zahlen: <b className="text-ink">{euro(toPay)}</b>{b.faellig.out > 0 && <>, davon <b className="text-firma-light">{euro(b.faellig.out)} schon fällig</b></>}</> : 'Alles bezahlt.'}
          {toCome > 0 && <> · Erwartet noch: <b className="text-plus">+{euro(toCome)}</b></>}
        </div>
      </div>
      <div className="desk:hidden">
        <Segmented label="Spalte" value={tab} onChange={setTab} options={(['faellig', 'kommt', 'erledigt'] as Column[]).map((c) => ({ value: c, label: `${COL[c].title} ${b[c].items.length}` }))} />
      </div>
      <div className="desk:hidden">{column(tab)}</div>
      <div className="hidden desk:grid grid-cols-3 gap-3 items-start">{(['faellig', 'kommt', 'erledigt'] as Column[]).map((c) => <div key={c}>{column(c)}</div>)}</div>
      <div className="text-[12px] text-ink-muted">Häkchen = bezahlt bzw. eingegangen. Was die Bank erkennt, hakt sich selbst ab. Budgets (Lebensmittel, Tanken …) stehen darunter extra.</div>
    </Card>
  );
};
