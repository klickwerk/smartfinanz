import { useMemo, useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { fixOverview, needOf, type FixGroup, type FixItem, type Need } from '../core/fixkosten';
import { Card, Segmented } from '../ui/Glass';
import { IconChevronRight } from '../ui/icons';
import { dayNum, euro, monthShort } from '../ui/format';
import type { Transaction } from '../types';

const NEED_COLOR: Record<Need, string> = { muss: '#9B87F5', kann: '#6EE7C8' };
const RHYTHM = { monthly: 'monatlich', quarterly: 'vierteljährlich', yearly: 'jährlich' } as const;
const perMo = (n: number) => `${euro(n)}/Monat`;

const Split = ({ g }: { g: { muss: number; kann: number } }) => {
  const total = Math.max(1, g.muss + g.kann);
  return (
    <div className="flex h-1.5 rounded-full overflow-hidden bg-white/[.08] gap-[2px]" aria-hidden>
      {g.muss > 0 && <div style={{ width: `${(g.muss / total) * 100}%`, background: NEED_COLOR.muss }} />}
      {g.kann > 0 && <div style={{ width: `${(g.kann / total) * 100}%`, background: NEED_COLOR.kann }} />}
    </div>
  );
};

const ItemLine = ({ i, onOpen }: { i: FixItem; onOpen: (t: Transaction) => void }) => (
  <button type="button" onClick={() => onOpen(i.source)} className="w-full flex items-center gap-3 px-4 py-2 text-left min-h-[48px] border-t border-white/[.06]">
    <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: NEED_COLOR[i.need] }} aria-label={i.need === 'muss' ? 'Muss' : 'Kann'} />
    <span className="flex-1 min-w-0">
      <span className="block text-[14px] font-semibold truncate">{i.title}</span>
      <span className="block text-xs text-ink-muted num">{i.rhythm === 'monthly' ? 'monatlich' : `${RHYTHM[i.rhythm]} ${euro(i.amount)}`} · nächste {dayNum(i.next)}. {monthShort(i.next)}</span>
    </span>
    <span className="text-[14px] font-semibold num">{euro(i.perMonth)}</span>
  </button>
);

const SubGroup = ({ g, onOpen }: { g: FixGroup; onOpen: (t: Transaction) => void }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="border-t border-white/[.08]">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="w-full flex items-center gap-3 px-4 py-3 text-left min-h-[52px]">
        <span className="text-[17px] w-6 text-center" aria-hidden>{g.emoji}</span>
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-semibold">{g.label} <span className="text-ink-muted font-normal text-[13px]">· {g.items.length}</span></span>
          <span className="block text-xs text-ink-muted num">{g.muss > 0 && `Muss ${euro(g.muss)}`}{g.muss > 0 && g.kann > 0 && ' · '}{g.kann > 0 && `Kann ${euro(g.kann)}`}</span>
        </span>
        <span className="text-[15px] font-bold num">{euro(g.perMonth)}</span>
        <IconChevronRight className={`text-ink-faint transition-transform ${open ? 'rotate-90' : ''}`} />
      </button>
      {open && <div className="pb-1">{g.items.map((i) => <ItemLine key={i.id} i={i} onOpen={onOpen} />)}</div>}
    </div>
  );
};

/** Monat → Fixkosten: was jeden Monat fix weggeht, als Baum mit Muss/Kann. */
export const FixkostenTab = ({ onEdit }: { onEdit: (t: Transaction) => void }) => {
  const f = useFinance();
  const [need, setNeed] = useState<'alle' | Need>('alle');
  const firma = useMemo(() => new Set(f.people.people.filter((p) => p.kind === 'firma').map((p) => p.id)), [f.people.people]);
  const base = useMemo(() => f.tx.allTransactions.filter((t) => need === 'alle' || needOf(t) === need), [f.tx.allTransactions, need]);
  const o = useMemo(() => fixOverview(base, new Date(), firma), [base, firma]);
  const all = useMemo(() => fixOverview(f.tx.allTransactions, new Date(), firma), [f.tx.allTransactions, firma]);

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-2">
        <Card className="rounded-[18px] px-3.5 py-3 flex flex-col gap-1.5">
          <div className="text-xs font-bold text-ink-muted">Privat fix</div>
          <div className="text-[22px] font-extrabold num leading-none">{perMo(all.privat.muss + all.privat.kann)}</div>
          <Split g={all.privat} />
          <div className="text-[12px] text-ink-muted num">Muss {euro(all.privat.muss)} · Kann {euro(all.privat.kann)}</div>
        </Card>
        <Card className="rounded-[18px] px-3.5 py-3 flex flex-col gap-1.5">
          <div className="text-xs font-bold text-ink-muted">Klickwerk fix</div>
          <div className="text-[22px] font-extrabold num leading-none">{perMo(all.firma.muss + all.firma.kann)}</div>
          <Split g={all.firma} />
          <div className="text-[12px] text-ink-muted num">Muss {euro(all.firma.muss)} · Kann {euro(all.firma.kann)}</div>
        </Card>
      </div>
      <div className="max-w-[320px]">
        <Segmented label="Filter" value={need} onChange={setNeed} options={[{ value: 'alle', label: 'Alle' }, { value: 'muss', label: 'Muss' }, { value: 'kann', label: 'Kann' }]} />
      </div>

      <div className="grid gap-3 desk:grid-cols-2 desk:items-start">
        {o.groups.map((g) => (
          <Card key={g.key} className="overflow-hidden">
            <div className="px-4 pt-3.5 pb-3 flex flex-col gap-2">
              <div className="flex items-baseline gap-2">
                <span className="text-[17px] mr-0.5" aria-hidden>{g.emoji}</span>
                <span className="text-[17px] font-bold flex-1">{g.label}</span>
                <span className="text-[17px] font-extrabold num">{perMo(g.perMonth)}</span>
              </div>
              <Split g={g} />
              <div className="text-[12px] text-ink-muted num">Muss {euro(g.muss)} · Kann {euro(g.kann)}</div>
            </div>
            {g.groups.map((c) => <SubGroup key={c.key} g={c} onOpen={onEdit} />)}
            {g.items.map((i) => <ItemLine key={i.id} i={i} onOpen={onEdit} />)}
          </Card>
        ))}
      </div>

      {o.oneOff.length > 0 && (
        <Card className="overflow-hidden">
          <div className="px-4 pt-3.5 pb-1 text-[15px] font-bold">Einmalig geplant (nächste 12 Monate)</div>
          {o.oneOff.map((i) => (
            <button key={i.id} type="button" onClick={() => onEdit(i.source)} className="w-full flex items-center gap-3 px-4 py-2 text-left min-h-[48px] border-t border-white/[.06]">
              <span className="flex-1 min-w-0 truncate text-[14px] font-semibold">{i.title}</span>
              <span className="text-xs text-ink-muted">{dayNum(i.next)}. {monthShort(i.next)}</span>
              <span className="text-[14px] font-semibold num">{euro(i.amount)}</span>
            </button>
          ))}
        </Card>
      )}
      <div className="text-[12px] text-ink-muted mx-1 leading-relaxed">
        <span style={{ color: NEED_COLOR.muss }}>●</span> Muss = läuft auf jeden Fall · <span style={{ color: NEED_COLOR.kann }}>●</span> Kann = ließe sich kündigen oder pausieren.
        Quartals- und Jahreszahlungen sind auf den Monat umgerechnet. Antippen zum Ändern (auch Muss/Kann bei Firmenkosten). Budgets und schwankende Posten wie Geschenke stehen bei „Budgets“.
      </div>
    </div>
  );
};
