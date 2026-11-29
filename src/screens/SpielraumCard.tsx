import { useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { afterSpending } from '../core/spielraum';
import { Card, FieldLabel, Pill, Sheet } from '../ui/Glass';
import { IconCheck, IconChevronRight } from '../ui/icons';
import { dayNum, euro, monthShort, parseEuro } from '../ui/format';

const monthName = (key: string) => new Date(`${key}-01T00:00:00`).toLocaleDateString('de-AT', { month: 'short', year: '2-digit' });
const signed = (n: number) => `${n < 0 ? '−' : ''}${euro(Math.abs(n))}`;

/**
 * Heute → Spielraum: "Was können wir uns leisten?"
 * Frei = engster Kontostand der nächsten 12 Monate nach allen Fixkosten, Budgets, SVS und Steuer-Rücklage.
 */
export const SpielraumCard = () => {
  const { spielraum: s } = useFinance();
  const [open, setOpen] = useState(false);
  const [wish, setWish] = useState('');
  if (!s) return null;
  const wishValue = parseEuro(wish);
  const after = Number.isFinite(wishValue) && wishValue > 0 ? afterSpending(s, wishValue) : null;
  const tight = s.free < 0;

  return (
    <>
      <Card as="button" className="rounded-[26px] px-5 py-4 text-left w-full flex items-center gap-3" onClick={() => setOpen(true)}>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-ink-muted">Spielraum · 12 Monate eingerechnet</div>
          <div className={`text-[34px] font-extrabold tracking-[-.04em] leading-tight num ${tight ? 'text-firma-light' : ''}`}>{signed(s.free)}</div>
          <div className="text-[13px] text-ink-muted">
            {tight
              ? <>Am {dayNum(s.lowest.date)}. {monthShort(s.lowest.date)} fehlen {euro(-s.free)}. Etwas verschieben oder Kann-Ring kürzen.</>
              : <>So viel kannst du heute ausgeben. Fixkosten, Budgets, SVS und Steuer-Rücklage sind schon abgezogen. Am knappsten wird es am {dayNum(s.lowest.date)}. {monthShort(s.lowest.date)}</>}
          </div>
        </div>
        <IconChevronRight className="text-ink-faint" />
      </Card>

      <Sheet open={open} onClose={() => setOpen(false)} title="Spielraum">
        <label><FieldLabel>Kann ich mir das leisten?</FieldLabel>
          <input className="field num" inputMode="decimal" placeholder="z. B. 300 fürs Auto" value={wish} onChange={(e) => setWish(e.target.value.replace(/[^0-9,.]/g, ''))} /></label>
        {after !== null && (
          after >= 0
            ? <Pill tone="plus" className="self-start"><IconCheck size={12} />Ja. Danach bleiben im engsten Moment noch {euro(after)}.</Pill>
            : <Pill className="self-start">Wird eng: Am {dayNum(s.lowest.date)}. {monthShort(s.lowest.date)} würden {euro(-after)} fehlen.</Pill>
        )}
        <div className="text-[13px] text-ink-muted mx-1 leading-relaxed">
          Start: Kontostand heute {euro(s.start)}. Dazu kommen alle geplanten Einnahmen, abgezogen werden alle offenen Posten und Budgets (in diesem Monat nur, was im Budget noch übrig ist). Frei ist der niedrigste Stand bis {monthShort(s.horizon)} {s.horizon.slice(0, 4)}.
        </div>
        <Card className="overflow-hidden">
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 px-4 py-2 text-xs font-bold text-ink-muted">
            <span>Monat</span><span className="text-right">Rein</span><span className="text-right">Raus</span><span className="text-right">Stand Ende</span>
          </div>
          {s.months.map((m) => (
            <div key={m.key} className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 px-4 py-2 border-t border-white/[.08] text-[14px] num">
              <span className="font-semibold">{monthName(m.key)}</span>
              <span className="text-right text-plus">{euro(m.income)}</span>
              <span className="text-right">{euro(m.expense)}</span>
              <span className={`text-right font-semibold ${m.end < 0 ? 'text-firma-light' : ''}`}>{signed(m.end)}</span>
            </div>
          ))}
        </Card>
        <div className="text-[13px] text-ink-muted mx-1">Schwankende Einnahmen wie ElevenLabs sind mit dem Durchschnitt eingeplant. Kommt weniger, wird es enger.</div>
      </Sheet>
    </>
  );
};
