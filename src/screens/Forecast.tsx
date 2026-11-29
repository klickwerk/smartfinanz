import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useFinance } from '../app/FinanceContext';
import { monthKey } from '../core/forecast';
import { earlyWarnings, monthOutlook, yearOutlook, type BankRow, type MonthEntry, type Tile, type Warning } from '../core/outlook';
import { Card, ScreenTitle, Segmented } from '../ui/Glass';
import { IconCheck, IconChevronLeft, IconChevronRight } from '../ui/icons';
import { dayNum, euro, monthShort } from '../ui/format';
import { showToast } from '../ui/toast';
import type { FinancialProject, Transaction } from '../types';
import { KostenTab } from './KostenTab';

type Tab = 'monat' | 'jahr' | 'kosten';
const readTab = (): Tab => { try { const t = localStorage.getItem('fb-forecast-tab'); return t === 'jahr' || t === 'kosten' ? t : 'monat'; } catch { return 'monat'; } };
const TILE: Record<Tile, { label: string; emoji: string; color: string }> = {
  haus: { label: 'Haus', emoji: '🏠', color: '#9B87F5' },
  familie: { label: 'Familie', emoji: '👨‍👩‍👦', color: '#6EE7C8' },
  firma: { label: 'Klickwerk', emoji: '💼', color: '#F6CF7A' },
  budgets: { label: 'Budgets', emoji: '🛒', color: '#8E8E93' },
};
const signed = (n: number) => `${n >= 0 ? '+' : '−'}${euro(Math.abs(n))}`;
const monthName = (key: string, long = true) => new Date(`${key}-01T00:00:00`).toLocaleDateString('de-AT', { month: long ? 'long' : 'short', year: key.slice(0, 4) !== String(new Date().getFullYear()) ? 'numeric' : undefined });

const mapBank = (r: any): BankRow => ({ id: r.id, date: r.booking_date, amount: Number(r.amount), matchedId: r.matched_id, counterparty: r.counterparty, remittance: r.remittance, kindOf: r.kind_of, category: r.category, ring: r.ring, project: r.project, budgetId: r.budget_id });
async function loadBankMonth(key: string): Promise<BankRow[]> {
  const [y, m] = key.split('-').map(Number);
  const end = new Date(y, m, 1);
  const { data } = await supabase.from('bank_transactions').select('id, booking_date, amount, matched_id, counterparty, remittance, kind_of, category, ring, project, budget_id, review_state')
    .gte('booking_date', `${key}-01`).lt('booking_date', `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-01`).limit(3000);
  return (data || []).filter((r: any) => r.review_state !== 'ignored').map(mapBank);
}

/** Forecast → Monat: Haus · Familie · Klickwerk mit echter Monatssumme, darunter alle Posten chronologisch. */
const ForecastMonat = ({ onEdit }: { onEdit: (t: Transaction) => void }) => {
  const f = useFinance();
  const [offset, setOffset] = useState(0);
  const now = new Date();
  const key = monthKey(new Date(now.getFullYear(), now.getMonth() + offset, 1));
  const [bank, setBank] = useState<BankRow[] | null>(null);
  const [rejected, setRejected] = useState<string[]>([]);
  const [showPaid, setShowPaid] = useState(true);
  useEffect(() => { setBank(null); if (key > monthKey(now)) { setBank([]); return; } loadBankMonth(key).then(setBank); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const budgetSpent = f.budgets.filter((b) => b.isActive).reduce((s, b) => s + Math.abs(b.spentAmount || 0), 0);
  const firma = useMemo(() => new Set(f.people.people.filter((p) => p.kind === 'firma').map((p) => p.id)), [f.people.people]);
  const o = useMemo(() => bank && monthOutlook({ key, today: now, transactions: f.tx.allTransactions, isDone: f.forecastInput.isDone, budgets: f.budgets, bank, budgetSpent, firmaPersonIds: firma }),
    [bank, key, f.tx.allTransactions, f.forecastInput.isDone, f.budgets, budgetSpent, firma]); // eslint-disable-line react-hooks/exhaustive-deps

  const confirm = async (e: MonthEntry) => {
    if (!e.suggestion) return;
    await supabase.from('bank_transactions').update({ matched_id: e.item.id, review_state: 'matched' }).eq('id', e.suggestion.id);
    if (!e.item.done) await f.toggleDone(e.item.source);
    setBank((b) => b && b.map((r) => (r.id === e.suggestion!.id ? { ...r, matchedId: e.item.id } : r)));
    showToast(`${e.item.title} als bezahlt verbucht`);
  };

  const open = o ? o.entries.filter((e) => e.status !== 'bezahlt') : [];
  const openSum = open.filter((e) => e.item.type === 'expense').reduce((s, e) => s + e.amount, 0);
  const entries = o ? o.entries.filter((e) => showPaid || e.status !== 'bezahlt') : [];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Vormonat" onClick={() => setOffset(offset - 1)} className="glass w-11 h-11 rounded-full flex items-center justify-center"><IconChevronLeft /></button>
        <div className="text-center">
          <div className="text-[22px] font-extrabold tracking-[-.02em]">{monthName(key)}</div>
          <div className="text-[13px] text-ink-muted">{o?.mode === 'vorschau' ? 'Vorschau laut Plan' : o?.mode === 'vergangen' ? 'laut Bank' : 'bis heute Bank, danach Plan'}
            {offset !== 0 && <> · <button type="button" onClick={() => setOffset(0)} className="text-link font-semibold">heute</button></>}</div>
        </div>
        <button type="button" aria-label="Nächster Monat" onClick={() => setOffset(offset + 1)} className="glass w-11 h-11 rounded-full flex items-center justify-center"><IconChevronRight size={18} /></button>
      </div>

      {!o ? <div className="h-[220px] skeleton rounded-[22px]" /> : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {(['haus', 'familie', 'firma'] as Tile[]).map((t) => {
              const dev = o.mode !== 'vorschau' && o.plan[t] > 0 ? (o.tiles[t] - o.plan[t]) / o.plan[t] : null;
              return (
                <Card key={t} className="rounded-[18px] px-3 py-2.5">
                  <div className="text-xs font-bold text-ink-muted">{TILE[t].emoji} {TILE[t].label}</div>
                  <div className="text-[20px] font-extrabold num leading-tight">{euro(o.tiles[t])}</div>
                  {dev !== null && Math.abs(dev) >= 0.05 && <div className={`text-[11px] num ${dev > 0 ? 'text-firma-light' : 'text-plus'}`}>{dev > 0 ? '+' : '−'}{Math.round(Math.abs(dev) * 100)} % ggü. Plan</div>}
                </Card>
              );
            })}
          </div>
          <Card className="px-4 py-3 flex flex-col gap-1 text-[14px] num">
            <div className="flex justify-between"><span className="text-ink-muted">Gesamt (inkl. Budgets {euro(o.tiles.budgets)})</span><b>{euro(o.total)}</b></div>
            <div className="flex justify-between"><span className="text-ink-muted">Rein</span><b className="text-plus">{euro(o.income)}</b></div>
            <div className="flex justify-between border-t border-white/[.1] pt-1"><span className="text-ink-muted">Ergebnis</span><b className={o.income - o.total >= 0 ? 'text-plus' : 'text-firma-light'}>{signed(o.income - o.total)}</b></div>
            {o.mode !== 'vergangen' && <div className="text-[12px] text-ink-muted">Noch offen: {euro(openSum)} in {open.filter((e) => e.item.type === 'expense').length} Posten</div>}
          </Card>

          <Card className="overflow-hidden">
            <div className="px-4 pt-3.5 pb-1 flex items-center gap-2">
              <span className="text-[16px] font-bold flex-1">Alle Posten im {monthName(key)}</span>
              <button type="button" onClick={() => setShowPaid(!showPaid)} className="text-link text-[13px] font-semibold min-h-[36px]">{showPaid ? 'Bezahlte ausblenden' : 'Bezahlte zeigen'}</button>
            </div>
            {entries.map((e) => {
              const paid = e.status === 'bezahlt';
              const sug = e.suggestion && !rejected.includes(e.item.id) ? e.suggestion : null;
              return (
                <div key={e.item.id} className={`border-t border-white/[.08] ${e.status === 'faellig' ? 'bg-[rgba(246,207,122,.05)]' : ''}`}>
                  <div className="flex items-center gap-3 px-4 py-2.5">
                    <button type="button" onClick={() => onEdit(e.item.source)} className="flex items-center gap-3 flex-1 min-w-0 text-left min-h-[44px]">
                      <div className="w-[34px] text-center flex-shrink-0">
                        <div className={`text-[16px] font-bold num ${paid ? 'text-ink-muted' : ''}`}>{e.item.date ? dayNum(e.item.date) : '–'}</div>
                        <div className="text-[11px] font-bold text-ink-muted">{e.item.date ? monthShort(e.item.date) : ''}</div>
                      </div>
                      <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: e.item.type === 'income' ? '#5EEA87' : TILE[e.tile].color }} aria-hidden />
                      <div className="flex-1 min-w-0">
                        <div className={`text-[15px] font-semibold truncate ${paid ? 'text-ink-muted line-through decoration-white/30' : ''}`}>{e.item.title}</div>
                        <div className="text-xs text-ink-muted">
                          {e.item.type === 'income' ? 'Einnahme' : TILE[e.tile].label}
                          {e.status === 'faellig' && <span className="text-firma-light"> · {e.item.type === 'income' ? 'noch nicht eingegangen' : 'fällig, nicht gefunden'}</span>}
                        </div>
                      </div>
                      <span className={`text-[15px] font-semibold num ${e.item.type === 'income' ? 'text-plus' : ''} ${paid ? 'opacity-60' : ''}`}>
                        {e.item.type === 'income' ? '+' : '−'}{e.item.source.kind === 'schwankt' && !paid ? 'ca. ' : ''}{euro(e.amount)}
                      </span>
                    </button>
                    <button type="button" onClick={() => f.toggleDone(e.item.source)} aria-label={paid ? `${e.item.title} wieder öffnen` : `${e.item.title} erledigt`}
                      className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 border ${paid ? 'bg-plus/80 border-plus text-black' : 'border-white/25 text-white/30 hover:text-white'}`}>
                      <IconCheck size={15} />
                    </button>
                  </div>
                  {sug && (
                    <div className="mx-4 mb-2.5 -mt-1 rounded-[14px] bg-white/[.06] px-3 py-2 flex items-center gap-2 text-[13px]">
                      <span className="flex-1 min-w-0">Ist das diese Zahlung? <b className="num">{euro(Math.abs(sug.amount))}</b> am {dayNum(sug.date)}. {monthShort(sug.date)} · <span className="text-ink-muted truncate">{sug.counterparty || sug.remittance}</span></span>
                      <button type="button" onClick={() => confirm(e)} className="min-h-[34px] px-3 rounded-full bg-white/90 text-black font-bold">Ja</button>
                      <button type="button" onClick={() => setRejected([...rejected, e.item.id])} className="min-h-[34px] px-2 text-ink-muted font-semibold">Nein</button>
                    </div>
                  )}
                </div>
              );
            })}
            {entries.length === 0 && <div className="px-4 py-3 text-sm text-ink-muted border-t border-white/[.08]">Keine Posten in diesem Monat.</div>}
          </Card>
        </>
      )}
    </div>
  );
};

/** Forecast → Jahr: 12 Monate, Ergebnis sicher bis Upside, Kontostand, teure Monate, Hebel. */
const ForecastJahr = () => {
  const f = useFinance();
  const today = new Date();
  const [soFar, setSoFar] = useState<{ income: number; expense: number } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    loadBankMonth(monthKey(today)).then((rows) => {
      const r = rows.filter((x) => x.kindOf !== 'transfer');
      setSoFar({ income: r.filter((x) => x.amount > 0).reduce((s, x) => s + x.amount, 0), expense: r.filter((x) => x.amount < 0).reduce((s, x) => s - x.amount, 0) });
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const year = useMemo(() => yearOutlook({ today, transactions: f.tx.allTransactions, isDone: f.forecastInput.isDone, budgets: f.budgets, konto: f.forecastInput.balances.konto, bankSoFar: soFar || undefined }),
    [f.tx.allTransactions, f.forecastInput.isDone, f.budgets, f.forecastInput.balances.konto, soFar]); // eslint-disable-line react-hooks/exhaustive-deps
  const warnings = useMemo(() => earlyWarnings(year, today), [year]); // eslint-disable-line react-hooks/exhaustive-deps
  const head = year[1] || year[0];
  const polster = f.accounts.balanceOf('notgroschen');

  return (
    <div className="flex flex-col gap-3">
      {head && (
        <Card className="rounded-[26px] p-5 flex flex-col gap-1">
          <div className="text-sm font-semibold text-ink-muted">Wie im Sales-Call</div>
          <div className="text-[19px] font-bold leading-snug">
            {monthName(head.key)} landet bei <span className={head.resultSure >= 0 ? 'text-plus' : 'text-firma-light'}>{signed(head.resultSure)}</span> sicher
            {head.resultAll !== head.resultSure && <>, bis <span className="text-plus">{signed(head.resultAll)}</span>, wenn die wahrscheinlichen Einnahmen kommen</>}.
          </div>
          {f.forecastInput.balances.konto === null && <div className="text-[13px] text-ink-muted mt-1">Trag im Profil den Kontostand ein, dann siehst du auch den Kontostand am Monatsende.</div>}
        </Card>
      )}

      {warnings.length > 0 && <Vorwarnungen warnings={warnings} />}

      <Card className="overflow-hidden">
        <div className="grid grid-cols-[64px_1fr_1fr] tab:grid-cols-[90px_1fr_1fr_1fr] gap-x-2 px-4 py-2 text-[11px] font-bold text-ink-muted uppercase tracking-wide">
          <span>Monat</span><span className="text-right">Ergebnis sicher</span><span className="text-right hidden tab:block">bis (mit Upside)</span><span className="text-right">Konto Ende</span>
        </div>
        {year.map((m) => {
          const isOpen = open === m.key;
          return (
            <div key={m.key} className="border-t border-white/[.08]">
              <button type="button" onClick={() => setOpen(isOpen ? null : m.key)} aria-expanded={isOpen}
                className="w-full grid grid-cols-[64px_1fr_1fr] tab:grid-cols-[90px_1fr_1fr_1fr] gap-x-2 items-center px-4 py-2.5 text-left text-[14px] num min-h-[48px]">
                <span className="font-semibold">{monthName(m.key, false)}{m.expensive && <span className="ml-1 text-firma-light" title="teurer Monat">●</span>}</span>
                <span className={`text-right font-bold ${m.resultSure >= 0 ? 'text-plus' : 'text-firma-light'}`}>{signed(m.resultSure)}</span>
                <span className="text-right hidden tab:block text-ink-muted">{signed(m.resultAll)}</span>
                <span className={`text-right ${m.endSure !== null && m.endSure < 0 ? 'text-firma-light font-bold' : ''}`}>{m.endSure === null ? '–' : signed(m.endSure)}</span>
              </button>
              {isOpen && (
                <div className="px-4 pb-3 flex flex-col gap-1 text-[13px] num">
                  <div className="flex justify-between"><span className="text-ink-muted">Einnahmen sicher</span><span>{euro(m.sure)}</span></div>
                  <div className="flex justify-between"><span className="text-ink-muted">wahrscheinlich</span><span>{euro(m.likely)}</span></div>
                  {m.upside > 0 && <div className="flex justify-between"><span className="text-ink-muted">Upside</span><span>{euro(m.upside)}</span></div>}
                  <div className="flex justify-between"><span className="text-ink-muted">Ausgaben inkl. Budgets</span><span>−{euro(m.expense)}</span></div>
                  {m.topCosts.length > 0 && <div className="text-ink-muted">Große Posten: {m.topCosts.map((c) => `${c.title} ${euro(c.amount)}`).join(' · ')}</div>}
                  {m.resultSure < 0 && (
                    <div className="mt-1 rounded-[12px] bg-[rgba(246,207,122,.08)] px-3 py-2 flex flex-col gap-0.5">
                      <b className="text-firma-light">Lücke {euro(-m.resultSure)} – so schließt du sie:</b>
                      {m.kannPosts > 0 && <span>• Kann-Posten verschieben: bis {euro(m.kannPosts)}</span>}
                      {m.kannBudgets > 0 && <span>• Kann-Budgets kürzen: bis {euro(m.kannBudgets)}</span>}
                      {m.likely > 0 && <span>• Wahrscheinliche Einnahmen einfordern: {euro(m.likely)}</span>}
                      {polster > 0 && <span>• Polster nutzen: {euro(Math.min(polster, -m.resultSure))} von {euro(polster)}</span>}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </Card>
      <div className="text-[12px] text-ink-muted mx-1">● = teurer Monat. Sicher heißt: nur Einnahmen, die fest sind (Gehalt, Familienbeihilfe). Ob eine Einnahme sicher, wahrscheinlich oder Upside ist, stellst du beim Bearbeiten ein.</div>
    </div>
  );
};

/** Vorwarnungen mit einem Tipp zur Rücklage (wird ein Ziel mit Monatsrate). */
export const Vorwarnungen = ({ warnings }: { warnings: Warning[] }) => {
  const f = useFinance();
  const [done, setDone] = useState<string[]>([]);
  const create = async (w: Warning) => {
    const due = `${w.key}-01`;
    const title = `Polster für ${monthName(w.key)}`;
    if (f.projects.some((p) => p.title === title)) { showToast('Diese Rücklage gibt es schon'); return; }
    const payload: Omit<FinancialProject, 'id'> = {
      title, description: `Jeden Monat ${euro(w.rate)} zurücklegen. Grund: ${w.reasons.join(', ')}`, targetAmount: w.rate * w.monthsLeft, currentAmount: 0,
      dueDate: due, participants: [], status: 'active', category: 'Rücklage', currency: 'EUR', familyId: f.family.userFamilyId, history: [],
    };
    await f.handleAddProject(payload);
    setDone([...done, w.key]);
    showToast(`Rücklage angelegt: ${euro(w.rate)} im Monat`);
  };
  return (
    <Card className="p-4 flex flex-col gap-2 border-[rgba(246,207,122,.35)]">
      <div className="text-[16px] font-bold">Vorwarnung</div>
      {warnings.map((w) => (
        <div key={w.key} className="flex flex-col gap-1.5 py-1">
          <div className="text-[14px] leading-snug"><b>{monthName(w.key)} wird teuer</b>{w.reasons.length > 0 && ` (${w.reasons.join(', ')})`}. Leg ab jetzt jeden Monat <b className="num">{euro(w.rate)}</b> zurück, dann geht er sich aus.</div>
          {done.includes(w.key)
            ? <span className="text-[13px] text-plus">✓ Rücklage angelegt, siehe Planung</span>
            : <button type="button" onClick={() => create(w)} className="self-start min-h-[40px] px-4 rounded-full bg-white/90 text-black font-bold text-[14px]">Rücklage anlegen</button>}
        </div>
      ))}
    </Card>
  );
};

/** Forecast: Monat · Jahr · Kosten. */
export const Forecast = ({ onEdit }: { onEdit: (t: Transaction) => void }) => {
  const f = useFinance();
  const [tab, setTabState] = useState<Tab>(readTab);
  const setTab = (t: Tab) => { setTabState(t); try { localStorage.setItem('fb-forecast-tab', t); } catch { /* egal */ } };
  return (
    <div className="flex flex-col gap-3">
      <ScreenTitle eyebrow={`${f.householdName} · Wo lande ich?`} title="Forecast" />
      <Segmented label="Ansicht" value={tab} onChange={setTab} options={[{ value: 'monat', label: 'Monat' }, { value: 'jahr', label: 'Jahr' }, { value: 'kosten', label: 'Kosten' }]} />
      {tab === 'monat' && <ForecastMonat onEdit={onEdit} />}
      {tab === 'jahr' && <ForecastJahr />}
      {tab === 'kosten' && <KostenTab onEdit={onEdit} />}
    </div>
  );
};
