import { useMemo, useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { autonomy, monthKey, ringSummary, toItem, ForecastItem } from '../core/forecast';
import { affordAt, frei } from '../core/spielraum';
import { useTaxEstimate } from '../hooks/useTaxEstimate';
import { Card, Divider, Dot, FieldLabel, PrimaryButton, RING_COLOR, RING_LABEL, Sheet } from '../ui/Glass';
import { RingStack } from '../ui/RingStack';
import { IconCheck, IconChevronRight, IconSparkle } from '../ui/icons';
import { dayNum, euro, monthShort, parseEuro, todayLabel } from '../ui/format';
import type { Transaction } from '../types';
import { Eingang, useEingang } from './Eingang';
import { Auffaellig, PruefenCard } from './Hinweise';

export const ItemRow = ({ item, onOpen, onToggle }: {
  item: ForecastItem; onOpen: (t: Transaction) => void; onToggle: (t: Transaction) => void;
}) => {
  const overdue = !item.done && !!item.date && item.date < new Date().toISOString().slice(0, 10);
  const meta = item.type === 'income' ? 'Einnahme' : `${RING_LABEL[item.ring!]} · ${item.kind}`;
  return (
    <div className="flex items-center gap-3 px-4 py-2.5">
      <button type="button" onClick={() => onOpen(item.source)} className="flex items-center gap-3 flex-1 min-w-0 text-left min-h-[44px]">
        <div className="w-[34px] text-center flex-shrink-0">
          <div className="text-[17px] font-bold num">{item.date ? dayNum(item.date) : '–'}</div>
          <div className="text-xs font-bold text-ink-muted">{item.date ? monthShort(item.date) : ''}</div>
        </div>
        <div className="flex-1 min-w-0">
          <div className={`text-[15px] font-semibold truncate ${item.done ? 'line-through text-ink-muted' : ''}`}>{item.title}</div>
          <div className="text-xs text-ink-muted flex items-center gap-1.5">
            {item.ring && <Dot color={RING_COLOR[item.ring]} size={7} />}
            {overdue ? <span className="text-firma-light">offen seit {dayNum(item.date!)}. {monthShort(item.date!)}</span> : meta}
            {item.canWait && ' · kann warten'}
          </div>
        </div>
        <div className={`text-[15px] font-semibold num ${item.type === 'income' ? 'text-plus' : ''}`}>
          {item.type === 'income' ? '+' : '−'}{euro(item.amount)}
        </div>
      </button>
      <button type="button" onClick={() => onToggle(item.source)} aria-label={item.done ? `${item.title} wieder öffnen` : `${item.title} erledigt`}
        className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 border transition-colors ${item.done ? 'bg-plus/90 border-plus text-black' : 'border-white/25 text-transparent hover:text-white/70'}`}>
        <IconCheck size={16} />
      </button>
    </div>
  );
};

/** Fragen aus den eigenen Daten (max. 8 Wörter, feste Anfänge). */
const suggestQuestions = (f: ReturnType<typeof useFinance>): string[] => {
  const today = new Date();
  const horizon = new Date(today.getFullYear(), today.getMonth() + 3, 1).toISOString().slice(0, 10);
  const incomes = new Map<string, number>();
  for (const t of f.forecastInput.transactions) {
    if (t.type === 'income' && t.date && t.date <= horizon) incomes.set(t.title, (incomes.get(t.title) || 0) + Math.abs(t.amount));
  }
  const sources = [...incomes.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name.replace(/\s*\(Woche \d\)/, ''));
  const nonSalary = sources.find((s) => !/gehalt|lohn/i.test(s));
  const goal = f.projects.find((p) => p.status === 'active');
  const qs: string[] = [];
  if (nonSalary) qs.push(`Was, wenn ${nonSalary} wegfällt?`);
  if (goal) qs.push(`Geht sich ${goal.title} aus?`);
  qs.push('Wo können wir diesen Monat sparen?');
  return [...new Set(qs)].slice(0, 3);
};

const askClaudeUrl = (q: string) =>
  `https://claude.ai/new?q=${encodeURIComponent(`${q} Nutze bitte den Financebaby-Konnektor und rechne mit den Werkzeugen spielraum und szenario.`)}`;

const monthName = (key: string) => new Date(`${key}-01T00:00:00`).toLocaleDateString('de-AT', { month: 'long', year: 'numeric' });
const signed = (n: number) => `${n < 0 ? '−' : ''}${euro(Math.abs(n))}`;

/** Ruhig-schlafen-Check: vier Punkte, grün = alles gut, sonst steht dabei, was zu tun ist. */
const Check = ({ ok, title, hint, onClick }: { ok: boolean; title: string; hint: string; onClick?: () => void }) => (
  <button type="button" onClick={onClick} className="flex items-start gap-2.5 text-left min-h-[44px] py-1">
    <span className={`mt-[3px] w-[18px] h-[18px] rounded-full flex items-center justify-center flex-shrink-0 ${ok ? 'bg-plus text-black' : 'border-2 border-firma-light'}`}>
      {ok && <IconCheck size={11} />}
    </span>
    <span className="min-w-0">
      <span className="block text-[14px] font-semibold">{title}</span>
      <span className={`block text-[13px] leading-snug ${ok ? 'text-ink-muted' : 'text-firma-light'}`}>{hint}</span>
    </span>
  </button>
);

export const Heute = ({ onEdit, go }: { onEdit: (t: Transaction) => void; go: (r: 'monat' | 'klickwerk' | 'zukunft' | 'profil') => void }) => {
  const f = useFinance();
  const today = new Date();
  const todayIso = today.toISOString().slice(0, 10);
  const loading = f.tx.isLoading || f.accounts.loading;
  const r = useMemo(() => frei(f.forecastInput), [f.forecastInput]);
  const rings = ringSummary(f.forecastInput, monthKey(today));
  const eingang = useEingang();
  const tax = useTaxEstimate();
  const auto = autonomy(f.forecastInput);
  const [open, setOpen] = useState(false);
  const [balanceOpen, setBalanceOpen] = useState(false);
  const [balance, setBalance] = useState('');
  const [wish, setWish] = useState('');
  const [wishMonth, setWishMonth] = useState(monthKey(today));

  // Nächste 7 Tage
  const in7 = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 7).toISOString().slice(0, 10);
  const week = f.forecastInput.transactions
    .filter((t) => t.date && !t.isBudgetTransaction && t.date >= todayIso && t.date <= in7)
    .map((t) => toItem(t, f.forecastInput.isDone, today))
    .filter((i) => !i.done)
    .sort((a, b) => a.date!.localeCompare(b.date!));

  // Check-Punkte
  const over = f.forecastInput.budgets.filter((b) => b.isActive && Math.abs(b.spentAmount || 0) > b.budgetedAmount);
  const planOk = over.length === 0 && (r.free ?? 0) >= 0;
  const taxNeed = tax.calc?.est.total ?? null;
  const taxHave = f.accounts.balanceOf('steuer');
  const polsterMonths = auto.months ?? 0;

  const wishValue = parseEuro(wish);
  const wishDate = wishMonth === monthKey(today) ? todayIso : `${wishMonth}-01`;
  const afford = Number.isFinite(wishValue) && wishValue > 0 ? affordAt(f.forecastInput, wishValue, wishDate) : null;
  const months = Array.from({ length: 12 }, (_, i) => monthKey(new Date(today.getFullYear(), today.getMonth() + i, 1)));

  const saveBalance = async () => {
    const v = parseEuro(balance);
    if (Number.isFinite(v)) await f.accounts.setBalance('konto', v, f.family.userFamilyId);
    setBalanceOpen(false);
  };

  return (
    <div className="flex flex-col gap-3">
      <div>
        <div className="text-[13px] font-semibold text-ink-muted">{f.householdName} · {todayLabel(today)}</div>
        <h1 className="text-[34px] font-extrabold tracking-[-.03em] leading-tight">Heute</h1>
      </div>

      <Card className="rounded-[26px] px-4 py-3 grid grid-cols-1 tab:grid-cols-2 desk:grid-cols-4 gap-x-4">
        {loading ? <div className="h-[88px] skeleton rounded-2xl col-span-full" /> : (
          <>
            <Check ok={planOk} title="Monat im Plan" onClick={() => go('monat')}
              hint={planOk ? 'Kein Budget überzogen, Frei ist im Plus.' : over.length ? `${over.map((b) => b.name).slice(0, 2).join(', ')} über Budget` : 'Frei ist im Minus. Etwas verschieben oder Kann kürzen.'} />
            <Check ok={eingang.entries.length === 0} title="Nichts offen"
              hint={eingang.entries.length === 0 ? 'Keine überfälligen Zahlungen, Eingang leer.' : `${eingang.entries.length} zu erledigen, siehe unten.`} />
            <Check ok={taxNeed !== null && taxHave >= taxNeed} title="Steuer gedeckt" onClick={() => go('klickwerk')}
              hint={taxNeed === null ? 'Wird berechnet …' : taxHave >= taxNeed ? `Steuer-Topf reicht (${euro(taxHave)}).` : `Steuer-Topf ${euro(taxHave)} von ${euro(taxNeed)}`} />
            <Check ok={polsterMonths >= 3} title="Polster da" onClick={() => go('zukunft')}
              hint={polsterMonths >= 3 ? `Trägt den Muss-Ring ${polsterMonths.toLocaleString('de-AT', { maximumFractionDigits: 1 })} Monate.` : `Trägt Muss ${polsterMonths.toLocaleString('de-AT', { maximumFractionDigits: 1 })} von 3 Monaten.`} />
          </>
        )}
      </Card>

      <Card as="button" className="rounded-[26px] px-5 py-[18px] flex items-center gap-4 text-left w-full" onClick={() => (r.free === null ? setBalanceOpen(true) : setOpen(true))}>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-ink-muted">{r.payday ? `Frei bis zum Gehalt (${dayNum(r.payday.date)}. ${monthShort(r.payday.date)})` : 'Frei in den nächsten Wochen'}</div>
          {loading ? <div className="h-[56px] w-[220px] skeleton rounded-2xl mt-1" /> : r.free !== null ? (
            <>
              <div className={`text-[50px] font-extrabold tracking-[-.05em] leading-[1.05] num ${r.free < 0 ? 'text-firma-light' : 'bg-gradient-to-b from-white to-[#C7C7CC] bg-clip-text text-transparent'}`}>{signed(r.free)}</div>
              <div className="text-[14px] text-ink-soft num">{r.free >= 0 ? `≈ ${euro(r.perDay!)} pro Tag · noch ${r.daysLeft} Tage` : `${r.daysLeft} Tage bis zum Gehalt`}</div>
              {r.later && <div className="text-[13px] text-firma-light mt-1">Später enger: am {dayNum(r.later.date)}. {monthShort(r.later.date)} nur {signed(r.later.balance)}.</div>}
            </>
          ) : (
            <div className="text-[15px] text-ink-soft mt-1 leading-snug">Trag deinen Kontostand ein oder verbinde die Bank im Profil, dann rechne ich aus, was bis zum Gehalt frei ist.</div>
          )}
        </div>
        <div className="hidden min-[380px]:block" aria-hidden>
          <RingStack label="Ringe diesen Monat" size={92} stroke={9} values={rings.map((x) => ({ ring: x.ring, progress: x.progress }))}
            center={<div className="text-[12px] font-bold text-ink-muted">{monthShort(todayIso)}</div>} />
        </div>
        <IconChevronRight className="text-ink-faint" />
      </Card>

      <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1 items-center" aria-label="Frag dein Geld">
        <span className="text-[#D7A8FF] flex-shrink-0"><IconSparkle /></span>
        {suggestQuestions(f).map((q) => (
          <a key={q} href={askClaudeUrl(q)} target="_blank" rel="noopener noreferrer"
            className="glass rounded-full px-3.5 min-h-[40px] flex items-center text-[13px] font-semibold whitespace-nowrap hover:bg-white/[.12]">{q}</a>
        ))}
      </div>

      <Eingang onEdit={onEdit} />
      <Auffaellig />
      <PruefenCard />

      {week.length > 0 && (
        <Card className="rounded-[26px] overflow-hidden">
          <div className="px-4 pt-3.5 pb-1 text-[16px] font-bold">Nächste 7 Tage</div>
          {week.map((item, i) => (
            <div key={item.id}>
              {i > 0 && <Divider inset={62} />}
              <ItemRow item={item} onOpen={onEdit} onToggle={f.toggleDone} />
            </div>
          ))}
        </Card>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title="Frei bis zum Gehalt">
        <div className="flex flex-col gap-1 text-[15px] num">
          <div className="flex justify-between"><span className="text-ink-muted">Kontostand heute</span><span>{euro(r.parts.konto)}</span></div>
          <div className="flex justify-between"><span className="text-ink-muted">+ Einnahmen bis zum Gehalt</span><span className="text-plus">+{euro(r.parts.income)}</span></div>
          <div className="flex justify-between"><span className="text-ink-muted">− Fällige Posten</span><span>−{euro(r.parts.fixed)}</span></div>
          <div className="flex justify-between"><span className="text-ink-muted">− Budgets anteilig ({r.daysLeft} Tage)</span><span>−{euro(r.parts.budgets)}</span></div>
          <div className="flex justify-between font-bold border-t border-white/[.1] pt-1"><span>Frei</span><span>{r.free === null ? '–' : signed(r.free)}</span></div>
        </div>
        {r.later && <div className="text-[13px] text-firma-light mx-1">Am {dayNum(r.later.date)}. {monthShort(r.later.date)} wird es mit {signed(r.later.balance)} am engsten. Das ist der Stand, der in den nächsten 12 Monaten nicht unterschritten werden sollte.</div>}

        <div className="glass-inset rounded-2xl p-3.5 flex flex-col gap-2.5">
          <div className="text-[15px] font-bold">Kann ich mir das leisten?</div>
          <div className="grid grid-cols-2 gap-2">
            <label><FieldLabel>Betrag</FieldLabel>
              <input className="field num" inputMode="decimal" placeholder="z. B. 300" value={wish} onChange={(e) => setWish(e.target.value.replace(/[^0-9,.]/g, ''))} /></label>
            <label><FieldLabel>Wann</FieldLabel>
              <select className="field" value={wishMonth} onChange={(e) => setWishMonth(e.target.value)}>
                {months.map((m, i) => <option key={m} value={m}>{i === 0 ? 'jetzt' : monthName(m)}</option>)}
              </select></label>
          </div>
          {afford && (afford.ok
            ? <div className="text-[14px] text-plus font-semibold">Ja. Danach bleiben im engsten Moment noch {euro(afford.lowest.balance)}.</div>
            : <div className="text-[14px] text-firma-light font-semibold">Wird eng: am {dayNum(afford.lowest.date)}. {monthShort(afford.lowest.date)} würden {euro(-afford.lowest.balance)} fehlen. Probier einen späteren Monat.</div>)}
        </div>
        <div className="text-[13px] text-ink-muted mx-1">Eingerechnet sind alle geplanten Posten, Budgets, SVS und die Steuer-Rücklage. Schwankende Einnahmen wie ElevenLabs zählen mit dem Durchschnitt.</div>
        <button type="button" onClick={() => { setOpen(false); go('monat'); }} className="text-link font-semibold min-h-[44px] self-start">Monat und Ringe ansehen</button>
      </Sheet>

      <Sheet open={balanceOpen} onClose={() => setBalanceOpen(false)} title="Kontostand"
        actions={<button type="button" onClick={saveBalance} className="text-link font-bold text-[16px] min-h-[44px]">Sichern</button>}>
        <label><FieldLabel>Was ist heute auf dem Konto?</FieldLabel>
          <input className="field num" inputMode="decimal" autoFocus placeholder="z. B. 2.400" value={balance} onChange={(e) => setBalance(e.target.value.replace(/[^0-9,.-]/g, ''))} /></label>
        <PrimaryButton type="button" onClick={saveBalance}>Sichern</PrimaryButton>
      </Sheet>
    </div>
  );
};
