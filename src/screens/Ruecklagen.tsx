import { useMemo, useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { reservePlan } from '../core/ruecklagen';
import { Card, FieldLabel, Sheet } from '../ui/Glass';
import { dayNum, euro, monthShort, parseEuro } from '../ui/format';

/** Hook, damit Monatsabschluss und Rücklagen dieselbe Zahl nutzen. */
export function useReservePlan() {
  const f = useFinance();
  const firma = useMemo(() => new Set(f.people.people.filter((p) => p.kind === 'firma').map((p) => p.id)), [f.people.people]);
  return useMemo(() => reservePlan(f.tx.transactions, { today: new Date(), firmaPersonIds: firma }), [f.tx.transactions, firma]);
}

const RHYTHM = { quarterly: 'vierteljährlich', yearly: 'jährlich', none: 'einmalig' } as const;

/** Zukunft → Rücklagen: Was nicht jeden Monat kommt, monatlich ansparen. */
export const Ruecklagen = () => {
  const f = useFinance();
  const plan = useReservePlan();
  const have = f.accounts.balanceOf('ruecklagen');
  const known = f.accounts.accounts.some((a) => a.kind === 'ruecklagen');
  const gap = plan.shouldHave - have;
  const [edit, setEdit] = useState(false);
  const [value, setValue] = useState('');
  const save = async () => {
    const v = parseEuro(value);
    if (Number.isFinite(v)) await f.accounts.setBalance('ruecklagen', v, f.family.userFamilyId);
    setEdit(false);
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 desk:grid-cols-2 desk:items-start">
        <Card className="rounded-[26px] p-5 flex flex-col gap-2">
          <div className="text-sm font-semibold text-ink-muted">Monatlich zur Seite legen</div>
          <div className="text-[40px] font-extrabold tracking-[-.04em] leading-none num">{euro(Math.ceil(plan.perMonth / 10) * 10)}</div>
          <div className="text-[13px] text-ink-muted leading-relaxed">Für {plan.items.length} Zahlungen, die nicht jeden Monat kommen. Am besten per Dauerauftrag am Gehaltstag in ein eigenes Pocket (z. B. „Rücklagen“ bei N26).</div>
        </Card>
        <Card className="p-5 flex flex-col gap-2 text-[14px] num">
          <div className="flex justify-between"><span className="text-ink-muted">Sollte heute im Topf sein</span><span className="font-semibold">{euro(plan.shouldHave)}</span></div>
          <div className="flex justify-between"><span className="text-ink-muted">Liegt im Rücklagen-Topf</span><span className="font-semibold">{known ? euro(have) : '–'}</span></div>
          <div className="flex justify-between"><span className="text-ink-muted">In den nächsten 90 Tagen fällig</span><span>{euro(plan.next90)}</span></div>
          {known && (gap > 0
            ? <div className="text-[13px] text-firma-light leading-relaxed">Es fehlen {euro(gap)}. Kein Drama: Mit den monatlichen {euro(Math.ceil(plan.perMonth / 10) * 10)} holst du das nach und nach auf, achte nur auf das, was bald fällig ist.</div>
            : <div className="text-[13px] text-plus">Gut gefüllt, du bist {euro(-gap)} voraus.</div>)}
          <button type="button" onClick={() => { setValue(known ? String(have) : ''); setEdit(true); }} className="glass-inset rounded-[14px] min-h-[44px] text-[15px] font-semibold mt-1">
            {known ? 'Stand aktualisieren' : 'Stand eintragen'}
          </button>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="px-4 pt-3.5 pb-1 text-[16px] font-bold">Wofür</div>
        {plan.items.map((i) => (
          <div key={i.id} className="px-4 py-2.5 border-t border-white/[.08] first-of-type:border-t-0 flex flex-col gap-1.5">
            <div className="flex items-baseline gap-2">
              <span className="flex-1 min-w-0 truncate text-[15px] font-semibold">{i.title}</span>
              <span className="text-[14px] font-semibold num">{euro(i.amount)}</span>
            </div>
            <div className="flex items-center gap-2 text-xs text-ink-muted num">
              <span className="flex-1">{RHYTHM[i.rhythm]} · nächste {dayNum(i.next)}. {monthShort(i.next)} · {euro(Math.ceil(i.perMonth))}/Monat</span>
              {i.rhythm !== 'none' && <span>Soll {euro(i.shouldHave)}</span>}
            </div>
            {i.rhythm !== 'none' && (
              <div className="h-1 rounded-full bg-white/10 overflow-hidden"><div className="h-full rounded-full bg-[#F6CF7A]" style={{ width: `${Math.round((i.shouldHave / i.amount) * 100)}%` }} /></div>
            )}
          </div>
        ))}
        {plan.items.length === 0 && <div className="px-4 py-3 text-sm text-ink-muted">Keine Quartals- oder Jahreszahlungen im Plan.</div>}
      </Card>
      <div className="text-[12px] text-ink-muted mx-1 leading-relaxed">„Soll“ heißt: Seit der letzten Zahlung jeden Monat gleich viel zur Seite gelegt. Firmenkosten zählen hier nicht, die zahlt Klickwerk.</div>

      <Sheet open={edit} onClose={() => setEdit(false)} title="Rücklagen-Topf"
        actions={<button type="button" onClick={save} className="text-link font-bold text-[16px] min-h-[44px]">Sichern</button>}>
        <label><FieldLabel>Aktueller Stand</FieldLabel>
          <input className="field num" inputMode="decimal" autoFocus value={value} placeholder="z. B. 800" onChange={(e) => setValue(e.target.value)} /></label>
      </Sheet>
    </div>
  );
};
