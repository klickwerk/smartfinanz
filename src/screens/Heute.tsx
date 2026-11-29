import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../app/FinanceContext';
import { freeUntilPayday, monthKey, ringSummary, upcoming, ForecastItem } from '../core/forecast';
import { Card, Divider, Dot, Pill, RING_COLOR, RING_LABEL, RING_TEXT, PrimaryButton, Sheet, FieldLabel } from '../ui/Glass';
import { RingStack } from '../ui/RingStack';
import { IconCheck, IconChevronRight, IconSparkle } from '../ui/icons';
import { autonomy } from '../core/forecast';
import { dayNum, euro, initials, monthShort, parseEuro, todayLabel } from '../ui/format';
import type { Transaction } from '../types';
import { BankInbox } from './BankInbox';
import { ZuKlaeren } from './ZuKlaeren';
import { SpielraumCard } from './SpielraumCard';
import { BudgetOverview } from './BudgetOverview';
import { BudgetDetail } from './BudgetDetail';
import type { Budget } from '../types';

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

/** Fragen aus den eigenen Daten (Regeln aus dem Konzept: max. 8 Wörter, feste Anfänge). */
const suggestQuestions = (f: ReturnType<typeof useFinance>): string[] => {
  const today = new Date();
  const horizon = new Date(today.getFullYear(), today.getMonth() + 3, 1).toISOString().slice(0, 10);
  const incomes = new Map<string, number>();
  for (const t of f.forecastInput.transactions) {
    if (t.type === 'income' && t.date && t.date <= horizon) incomes.set(t.title, (incomes.get(t.title) || 0) + Math.abs(t.amount));
  }
  const sources = [...incomes.entries()].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  const nonSalary = sources.find((s) => !/gehalt|lohn/i.test(s));
  const goal = f.projects.find((p) => p.status === 'active');
  const a = autonomy(f.forecastInput);
  const qs: string[] = [];
  if (nonSalary) qs.push(`Was, wenn ${nonSalary} morgen wegbricht?`);
  if (a.months === null || a.months < 6) qs.push('Wie viele Monate wären wir unabhängig?');
  if (goal) qs.push(`Geht sich ${goal.title} aus?`);
  if (qs.length < 3) qs.push('Was bringt ein Sparmonat im Kann-Ring?');
  if (qs.length < 3) qs.push('Reicht der Topf für die nächste SVS?');
  return qs.slice(0, 3);
};

const askClaudeUrl = (q: string) =>
  `https://claude.ai/new?q=${encodeURIComponent(`${q} Nutze bitte den smartfinanz-Konnektor und rechne mit dem Werkzeug szenario.`)}`;

export const Heute = ({ onEdit, goRinge, goProfil }: {
  onEdit: (t: Transaction) => void; goRinge: () => void; goProfil: () => void;
}) => {
  const { user } = useAuth();
  const f = useFinance();
  const today = new Date();
  const rings = ringSummary(f.forecastInput, monthKey(today));
  const free = freeUntilPayday(f.forecastInput);
  const next = upcoming(f.forecastInput, 6);
  const [balanceOpen, setBalanceOpen] = useState(false);
  const [budgetDetail, setBudgetDetail] = useState<Budget | null>(null);
  const [balance, setBalance] = useState('');
  const name = (user?.user_metadata?.full_name as string) || user?.email || '';

  const saveBalance = async () => {
    const v = parseEuro(balance);
    if (Number.isFinite(v)) await f.accounts.setBalance('konto', v, f.family.userFamilyId);
    setBalanceOpen(false);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-between items-end">
        <div>
          <div className="text-[13px] font-semibold text-ink-muted">{f.householdName} · {todayLabel(today)}</div>
          <h1 className="text-[34px] font-extrabold tracking-[-.03em] leading-tight">Heute</h1>
        </div>
        <button type="button" onClick={goProfil} aria-label="Profil & Einstellungen"
          className="glass w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold desk:hidden">
          {initials(name)}
        </button>
      </div>

      <div className="grid gap-3 desk:grid-cols-[1.3fr_1fr]">
        <Card className="rounded-[26px] px-5 py-[18px] flex items-center gap-4">
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-ink-muted">
              {free.payday ? 'Frei bis zum Gehalt' : 'Frei in den nächsten Wochen'}
            </div>
            {free.free !== null ? (
              <>
                <div className="text-[50px] font-extrabold tracking-[-.05em] leading-[1.05] bg-gradient-to-b from-white to-[#C7C7CC] bg-clip-text text-transparent num">
                  {free.free < 0 ? '−' : ''}{euro(free.free)}
                </div>
                {free.free >= 0 ? (
                  <Pill tone="plus" className="mt-1.5"><IconCheck size={12} />≈ {euro(free.perDay!)} pro Tag</Pill>
                ) : (
                  <Pill className="mt-1.5">weniger Polster · {free.daysLeft} Tage</Pill>
                )}
              </>
            ) : (
              <>
                <div className="text-[15px] text-ink-soft mt-1 leading-snug">Trag deinen Kontostand ein, dann rechne ich aus, was bis zum Gehalt frei ist.</div>
                <PrimaryButton type="button" className="mt-3 min-h-[44px] text-[15px]" onClick={() => setBalanceOpen(true)}>Kontostand eintragen</PrimaryButton>
              </>
            )}
          </div>
          <button type="button" onClick={goRinge} aria-label="Ringe ansehen">
            <RingStack label="Ringe diesen Monat" values={rings.map((r) => ({ ring: r.ring, progress: r.progress }))}
              center={<div className="text-xs font-bold text-ink-muted tracking-[.06em]">{monthShort(today.toISOString())}</div>} />
          </button>
        </Card>

        <div className="grid grid-cols-3 gap-2 desk:grid-cols-1 desk:gap-3">
          {rings.map((r) => (
            <button key={r.ring} type="button" onClick={goRinge} className="glass rounded-[18px] px-3 py-2.5 text-left desk:flex desk:items-center desk:justify-between desk:px-5">
              <div className={`text-xs font-bold ${RING_TEXT[r.ring]}`}>{RING_LABEL[r.ring]}</div>
              <div>
                <div className="text-base font-bold num">{euro(r.paid)}</div>
                <div className="text-xs text-ink-muted num">von {euro(r.planned)}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      <SpielraumCard />

      <BudgetOverview compact onOpen={setBudgetDetail} />
      <BudgetDetail budget={budgetDetail} onClose={() => setBudgetDetail(null)} />

      <ZuKlaeren />

      <BankInbox />

      <Card className="rounded-[26px] p-3.5 flex flex-col gap-2">
        <div className="flex items-center gap-2 px-0.5">
          <span className="text-[#D7A8FF]"><IconSparkle /></span>
          <span className="text-[15px] font-bold">Frag dein Geld</span>
          <button type="button" onClick={goProfil} className="ml-auto text-xs text-ink-muted hover:text-ink">mit Claude, aus euren Zahlen</button>
        </div>
        {suggestQuestions(f).map((q) => (
          <a key={q} href={askClaudeUrl(q)} target="_blank" rel="noopener noreferrer"
            className="glass-inset flex items-center gap-2.5 px-3.5 py-3 rounded-2xl text-[14px] font-semibold text-ink hover:bg-white/[.12] transition-colors min-h-[44px]">
            <span className="flex-1">{q}</span><IconChevronRight className="text-ink-faint" />
          </a>
        ))}
      </Card>

      <Card className="rounded-[26px] overflow-hidden">
        <div className="px-4 pt-3.5 pb-1 text-[15px] font-bold">Als Nächstes</div>
        {next.length === 0 ? (
          <div className="px-4 pb-4 pt-1 text-sm text-ink-muted">Nichts offen. Mit dem Plus legst du Einnahmen und Ausgaben an.</div>
        ) : (
          next.map((item, i) => (
            <div key={item.id}>
              {i > 0 && <Divider inset={62} />}
              <ItemRow item={item} onOpen={onEdit} onToggle={f.toggleDone} />
            </div>
          ))
        )}
      </Card>

      <Sheet open={balanceOpen} onClose={() => setBalanceOpen(false)} title="Kontostand"
        actions={<button type="button" onClick={saveBalance} className="text-link font-bold text-[16px] min-h-[44px]">Sichern</button>}>
        <label>
          <FieldLabel>Was ist heute auf dem Konto?</FieldLabel>
          <input className="field num" inputMode="decimal" autoFocus placeholder="z. B. 2.400" value={balance}
            onChange={(e) => setBalance(e.target.value.replace(/[^0-9,.-]/g, ''))} />
        </label>
        <div className="text-sm text-ink-muted mx-1">Notgroschen und Steuer-Topf trägst du unter Ziele ein.</div>
      </Sheet>
    </div>
  );
};
