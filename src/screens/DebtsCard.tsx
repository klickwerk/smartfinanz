import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { debtStatus, extraPayment, payoff, type Debt } from '../core/debts';
import { Card } from '../ui/Glass';
import { IconChevronRight } from '../ui/icons';
import { euro, parseEuro } from '../ui/format';

const monthYear = (iso: string | null) => (iso ? new Date(`${iso.slice(0, 7)}-01T00:00:00`).toLocaleDateString('de-AT', { month: 'short', year: 'numeric' }) : '–');

/** Töpfe → Schulden & Raten: Restschuld, letzte Rate, Fortschritt und was Ratenkäufe kosten. */
export const DebtsCard = () => {
  const [debts, setDebts] = useState<Debt[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [once, setOnce] = useState('100');
  const [monthlyExtra, setMonthlyExtra] = useState('');

  useEffect(() => {
    supabase.from('debts').select('*').order('end_date', { ascending: true, nullsFirst: false }).then(({ data }) => {
      setDebts((data || []).map((r: any) => ({
        id: r.id, name: r.name, creditor: r.creditor, reference: r.reference, monthlyRate: Number(r.monthly_rate),
        firstDate: r.first_date, endDate: r.end_date, finalRate: r.final_rate === null ? null : Number(r.final_rate),
        balance: r.balance === null ? null : Number(r.balance), monthlyCost: r.monthly_cost === null ? null : Number(r.monthly_cost),
        note: r.note,
      })));
    });
  }, []);
  if (!debts || debts.length === 0) return null;

  const today = new Date();
  const rows = debts.map((d) => ({ d, s: debtStatus(d, today) }));
  const total = rows.reduce((s, r) => s + (Number.isFinite(r.s.remainingAmount) ? r.s.remainingAmount : 0), 0);
  const monthly = debts.reduce((s, d) => s + d.monthlyRate, 0);
  const lastEnd = rows.map((r) => r.s.endDate).filter(Boolean).sort().pop() || null;

  return (
    <Card className="overflow-hidden">
      <div className="px-4 pt-3.5 pb-2">
        <div className="flex items-baseline gap-2">
          <span className="text-[16px] font-bold flex-1">Schulden & Raten</span>
          <span className="text-[16px] font-extrabold num">{euro(total)} offen</span>
        </div>
        <div className="text-xs text-ink-muted num">{euro(monthly)} pro Monat · schuldenfrei voraussichtlich {monthYear(lastEnd)}</div>
      </div>
      {rows.map(({ d, s }) => {
        const isAccount = !d.firstDate || !d.endDate;
        const fast = isAccount && d.balance ? payoff(d.balance, 100, d.monthlyCost ?? 0) : null;
        const now = isAccount && d.balance ? payoff(d.balance, d.monthlyRate, d.monthlyCost ?? 0) : null;
        return (
          <div key={d.id} className="border-t border-white/[.08]">
            <button type="button" onClick={() => setOpen(open === d.id ? null : d.id)} aria-expanded={open === d.id} className="w-full text-left px-4 py-2.5 flex flex-col gap-1.5">
              <div className="flex items-center gap-2">
                <span className="flex-1 text-[15px] font-semibold truncate">{d.name}</span>
                <span className="text-[15px] font-bold num">{Number.isFinite(s.remainingAmount) ? euro(s.remainingAmount) : '–'}</span>
                <IconChevronRight className={`text-ink-faint transition-transform ${open === d.id ? 'rotate-90' : ''}`} />
              </div>
              {!isAccount && (
                <div className="h-[6px] rounded-full bg-white/[.08] overflow-hidden" role="progressbar" aria-valuenow={Math.round(s.progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label={`${d.name}: ${Math.round(s.progress * 100)} % abbezahlt`}>
                  <div className="h-full rounded-full bg-plus/80" style={{ width: `${s.progress * 100}%` }} />
                </div>
              )}
              <div className="text-xs text-ink-muted num">
                {euro(d.monthlyRate)}/Monat · {isAccount ? (s.endDate ? `bei dieser Rate fertig ca. ${monthYear(s.endDate)}` : 'Rate deckt die Kosten nicht') : `noch ${s.remaining} Raten · letzte ${monthYear(s.endDate)}`}
              </div>
            </button>
            {open === d.id && (
              <div className="px-4 pb-3 flex flex-col gap-1 text-[13px] text-ink-soft">
                {d.creditor && <div>Gläubiger: {d.creditor}{d.reference ? ` · ${d.reference}` : ''}</div>}
                {!isAccount && <div>{s.paid} von {s.paid + s.remaining} Raten bezahlt{d.finalRate && d.finalRate !== d.monthlyRate ? ` · Schlussrate ${euro(d.finalRate)}` : ''}</div>}
                {isAccount && d.monthlyCost ? (
                  <>
                    <div>Saldo {euro(d.balance ?? 0)} · davon gehen jeden Monat ca. <b>{euro(d.monthlyCost)}</b> für Zinsen und Zahlschutz weg, nur {euro(Math.max(0, d.monthlyRate - d.monthlyCost))} tilgen.</div>
                    {now?.costs != null && <div>Bei {euro(d.monthlyRate)}/Monat kostet der Rest noch ca. <b>{euro(now.costs)}</b> extra.</div>}
                    {fast?.costs != null && now?.costs != null && <div className="text-plus">Mit 100 €/Monat wärst du in {fast.months} Monaten fertig und sparst ca. {euro(now.costs - fast.costs)}.</div>}
                  </>
                ) : null}
                {(d as any).note && <div className="text-ink-muted">{(d as any).note}</div>}
                <div className="glass-inset rounded-2xl p-3 mt-1.5 flex flex-col gap-2">
                  <div className="text-[14px] font-bold text-ink">Was bringt eine Extrazahlung?</div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-xs text-ink-muted">Diesen Monat extra
                      <input className="field num mt-1" inputMode="decimal" value={once} onChange={(e) => setOnce(e.target.value)} aria-label={`${d.name}: einmalig extra`} /></label>
                    <label className="text-xs text-ink-muted">Jeden Monat mehr
                      <input className="field num mt-1" inputMode="decimal" value={monthlyExtra} placeholder="0" onChange={(e) => setMonthlyExtra(e.target.value)} aria-label={`${d.name}: monatlich mehr`} /></label>
                  </div>
                  {(() => {
                    const e = extraPayment(d, today, parseEuro(once) || 0, parseEuro(monthlyExtra) || 0);
                    if (e.monthsAfter === null) return <div className="text-firma-light">Mit dieser Rate wird die Schuld nicht kleiner.</div>;
                    const saved = (e.monthsBefore ?? 0) - e.monthsAfter;
                    return (
                      <div className="text-[14px] leading-relaxed">
                        Fertig <b>{monthYear(e.endAfter)}</b> statt {monthYear(e.endBefore)}{saved > 0 ? <> · <span className="text-plus font-semibold">{saved} {saved === 1 ? 'Monat' : 'Monate'} früher</span></> : null}.
                        {e.saved > 0 && <> Du sparst ca. <b className="text-plus">{euro(e.saved)}</b> Zinsen und Zahlschutz.</>}
                        {!isAccount && <div className="text-xs text-ink-muted mt-1">Bei Vergleichen mit Inkasso die Sondertilgung vorher kurz schriftlich ankündigen, damit sie auf die Restschuld angerechnet wird.</div>}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}
          </div>
        );
      })}
      <div className="px-4 py-2.5 border-t border-white/[.08] text-[12px] text-ink-muted">Ein Zahlungsverzug kann die Vergleiche widerrufen. Die Raten stehen deshalb im Muss-Ring und hören in der Planung nach der letzten Rate von selbst auf.</div>
    </Card>
  );
};
