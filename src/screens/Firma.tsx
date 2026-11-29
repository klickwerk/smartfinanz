import { useCallback, useEffect, useMemo, useState } from 'react';
import { timesPerYear } from '../core/recurrence';
import type { Transaction } from '../types';
import { loadFirmaRows, invalidateFirmaRows, type FirmaRow } from '../app/firmaRows';
import { comparePeriod, delta, inPeriod, lastPeriods, periodAt, type CompareMode, type Granularity } from '../core/periods';
import { supabase } from '../lib/supabaseClient';
import { useFinance } from '../app/FinanceContext';
import { companyOverview, type CompanyRow, type ProjectGroup } from '../core/firma';
import { Card, ScreenTitle, Segmented } from '../ui/Glass';
import { IconChevronLeft, IconChevronRight, IconTrash } from '../ui/icons';
import { dayNum, euro, monthShort } from '../ui/format';
import { AssignSheet, type AssignTarget } from './AssignSheet';
import { TaxCard } from './TaxCard';

type Withdrawal = { id: string; date: string; amount: number; note: string | null };
const eur = (n: number) => `${n < 0 ? '−' : ''}${euro(Math.abs(n))}`;
const perMonthOf = (t: Transaction) => (Math.abs(t.amount) * timesPerYear(t)) / 12;

/** Veränderung als Text, z. B. "+320 € (+18 %)". Bei Kosten ist weniger gut (invert). */
const DeltaText = ({ now, before, invert = false }: { now: number; before: number; invert?: boolean }) => {
  const d = delta(now, before);
  if (Math.abs(d.abs) < 0.5) return <span className="text-ink-muted">gleich</span>;
  const good = invert ? d.abs < 0 : d.abs > 0;
  const pct = d.pct === null ? '' : ` (${d.pct > 0 ? '+' : '−'}${Math.round(Math.abs(d.pct) * 100)} %)`;
  return <span className={`num font-semibold ${good ? 'text-plus' : 'text-firma-light'}`}>{d.abs > 0 ? '▲ +' : '▼ −'}{euro(Math.abs(d.abs))}{pct}</span>;
};

const RowLine = ({ r, onOpen }: { r: CompanyRow; onOpen: (r: CompanyRow) => void }) => (
  <button type="button" onClick={() => onOpen(r)} className="w-full flex items-center gap-3 px-4 py-2 text-left border-t border-white/[.06] min-h-[44px]">
    <span className="text-xs text-ink-muted w-[52px] num">{dayNum(r.date)}. {monthShort(r.date)}</span>
    <span className="flex-1 min-w-0 text-[14px] truncate">{r.counterparty || r.category || 'Umsatz'}</span>
    <span className={`text-[14px] font-semibold num ${r.amount > 0 ? 'text-plus' : ''}`}>{r.amount > 0 ? '+' : '−'}{euro(Math.abs(r.amount))}</span>
  </button>
);

const ProjectCard = ({ p, before, onOpen }: { p: ProjectGroup; before?: number; onOpen: (r: CompanyRow) => void }) => {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Card className="overflow-hidden">
      <div className="px-4 pt-3.5 pb-2 flex items-baseline gap-2">
        <span className="text-[16px] font-bold flex-1">{p.project}</span>
        <span className={`text-[16px] font-extrabold num ${p.result >= 0 ? 'text-plus' : 'text-firma-light'}`}>{eur(p.result)}</span>
      </div>
      {before !== undefined && <div className="px-4 -mt-1 pb-1 text-xs"><DeltaText now={p.result} before={before} /></div>}
      <div className="px-4 pb-2 text-xs text-ink-muted num">{euro(p.income)} Einnahmen · {euro(p.expense)} Kosten</div>
      {p.incomeByCategory.map((c) => (
        <div key={c.category}>
          <button type="button" onClick={() => setOpen(open === c.category ? null : c.category)} aria-expanded={open === c.category}
            className="w-full flex items-center gap-2 px-4 py-2.5 border-t border-white/[.08] text-left">
            <span className="flex-1 text-[15px]">{c.category} <span className="text-xs text-ink-muted">· {c.rows.length}×</span></span>
            <span className="text-[15px] font-semibold num text-plus">{euro(c.total)}</span>
            <IconChevronRight className={`text-ink-faint transition-transform ${open === c.category ? 'rotate-90' : ''}`} />
          </button>
          {open === c.category && c.rows.map((r) => <RowLine key={r.id} r={r} onOpen={onOpen} />)}
        </div>
      ))}
      {p.expenses.length > 0 && (
        <>
          <button type="button" onClick={() => setOpen(open === '__kosten' ? null : '__kosten')} aria-expanded={open === '__kosten'}
            className="w-full flex items-center gap-2 px-4 py-2.5 border-t border-white/[.08] text-left">
            <span className="flex-1 text-[15px]">Kosten <span className="text-xs text-ink-muted">· {p.expenses.length}×</span></span>
            <span className="text-[15px] font-semibold num">−{euro(p.expense)}</span>
            <IconChevronRight className={`text-ink-faint transition-transform ${open === '__kosten' ? 'rotate-90' : ''}`} />
          </button>
          {open === '__kosten' && p.expenses.map((r) => <RowLine key={r.id} r={r} onOpen={onOpen} />)}
        </>
      )}
    </Card>
  );
};

/** Klickwerk: Gewinn je Monat, Quartal oder Jahr mit Vergleich, Steuer & SVS, Projekte. */
export const Firma = () => {
  const f = useFinance();
  const [gran, setGran] = useState<Granularity>('quartal');
  const [offset, setOffset] = useState(0);
  const [mode, setMode] = useState<CompareMode>('vorjahr');
  const [all, setAll] = useState<FirmaRow[] | null>(null);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [target, setTarget] = useState<AssignTarget | null>(null);
  const [error, setError] = useState<string | null>(null);

  const today = useMemo(() => new Date(), []);
  const cmpMode: CompareMode = gran === 'jahr' ? 'vorjahr' : mode;
  const period = useMemo(() => periodAt(gran, offset, today), [gran, offset, today]);
  const cmp = useMemo(() => comparePeriod(period, gran, cmpMode, today), [period, gran, cmpMode, today]);

  const load = useCallback(async (fresh = false) => {
    if (fresh) invalidateFirmaRows();
    try {
      const [rows, w] = await Promise.all([loadFirmaRows(), supabase.from('company_withdrawals').select('id, date, amount, note').order('date', { ascending: false })]);
      setAll(rows);
      setWithdrawals((w.data || []).map((r: any) => ({ ...r, amount: Number(r.amount) })));
      setError(null);
    } catch (e) { setError((e as Error).message); setAll([]); }
  }, []);
  useEffect(() => { load(); }, [load]);

  // Steuer-Rücklage pro Monat aus dem Plan ("Rücklage Einkommensteuer")
  const taxPerMonth = useMemo(() => f.tx.transactions.filter((t) => !t.generatedFrom && /rücklage (einkommensteuer|steuer)/i.test(t.title))
    .reduce((s, t) => s + perMonthOf(t), 0), [f.tx.transactions]);

  const rows = useMemo(() => (all || []).filter((r) => inPeriod(r.date, period)).sort((a, b) => b.date.localeCompare(a.date)), [all, period]);
  const cmpRows = useMemo(() => (all || []).filter((r) => inPeriod(r.date, cmp)), [all, cmp]);
  const periodW = withdrawals.filter((w) => inPeriod(w.date, period));
  const o = useMemo(() => companyOverview(rows, periodW, { taxReservePerMonth: taxPerMonth, months: period.months }), [rows, periodW, taxPerMonth, period.months]);
  const c = useMemo(() => companyOverview(cmpRows, [], { taxReservePerMonth: taxPerMonth, months: cmp.months }), [cmpRows, taxPerMonth, cmp.months]);
  const cmpByProject = useMemo(() => new Map(c.projects.map((p) => [p.project, p.result])), [c]);
  const hasCmpData = cmpRows.length > 0;

  // Verlauf: Gewinn der letzten Perioden
  const history = useMemo(() => {
    const ps = lastPeriods(gran, offset, gran === 'monat' ? 12 : gran === 'quartal' ? 8 : 6, today);
    return ps.map((p, i) => {
      const rs = (all || []).filter((r) => inPeriod(r.date, p));
      const income = rs.reduce((s, r) => s + Math.max(0, r.amount), 0);
      const expense = rs.reduce((s, r) => s + Math.max(0, -r.amount), 0);
      return { p, off: offset - (ps.length - 1 - i), income, expense, profit: income - expense, empty: rs.length === 0 };
    });
  }, [all, gran, offset, today]);
  const maxAbs = Math.max(1, ...history.map((h) => Math.abs(h.profit)));
  const hasNeg = history.some((h) => h.profit < 0);

  const reserveBalance = f.accounts.balanceOf('steuer');
  const reserveGap = Math.max(0, o.taxReserve - reserveBalance);

  // Fällig, aber nicht abgebucht: monatliche Firmenposten ohne Abbuchung in den letzten 35 Tagen
  const [lastSeen, setLastSeen] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    supabase.from('bank_transactions').select('matched_id, booking_date').not('matched_id', 'is', null)
      .gte('booking_date', new Date(Date.now() - 120 * 86400000).toISOString().slice(0, 10)).limit(2000)
      .then(({ data }) => {
        const m = new Map<string, string>();
        for (const r of (data || []) as { matched_id: string; booking_date: string }[]) {
          const id = r.matched_id.slice(0, 36);
          if (!m.has(id) || m.get(id)! < r.booking_date) m.set(id, r.booking_date);
        }
        setLastSeen(m);
      });
  }, []);
  const missing = useMemo(() => f.tx.transactions.filter((t) => !t.generatedFrom && t.type === 'expense' && t.recurrence === 'monthly' && t.project
    && !/rücklage/i.test(t.title) && lastSeen.size > 0 && (() => {
      const seen = lastSeen.get(t.id);
      return !!seen && (Date.now() - Date.parse(seen)) / 86400000 > 35;
    })()), [f.tx.transactions, lastSeen]);

  // Plan pro Monat je Projekt
  const plan = useMemo(() => {
    const m = new Map<string, { income: number; expense: number }>();
    for (const t of f.tx.transactions) {
      if (t.generatedFrom || !t.project || !t.recurrence || t.recurrence === 'none' || /rücklage (einkommensteuer|steuer)/i.test(t.title)) continue;
      const g = m.get(t.project) || { income: 0, expense: 0 };
      const v = perMonthOf(t);
      if (t.type === 'income') g.income += v; else g.expense += v;
      m.set(t.project, g);
    }
    return [...m.entries()].sort((a, b) => b[1].income - a[1].income);
  }, [f.tx.transactions]);

  const openRow = (r: CompanyRow) => {
    const fr = r as FirmaRow;
    if (fr.source !== 'bank') { window.location.hash = `#/pruefen`; return; }
    const raw = fr.raw;
    setTarget({ id: r.id, bookingDate: r.date, amount: r.amount, counterparty: r.counterparty, remittance: raw?.remittance ?? null,
      kind: raw?.kind_of, budgetId: raw?.budget_id, category: r.category, ring: raw?.ring, personId: raw?.person_id, project: r.project });
  };

  const margin = (x: { income: number; profit: number }) => (x.income > 0 ? Math.round((x.profit / x.income) * 100) : null);
  const cmpLabel = gran === 'jahr' ? 'Vorjahr' : cmpMode === 'vorjahr' ? (gran === 'monat' ? 'Vorjahresmonat' : 'Vorjahresquartal') : (gran === 'monat' ? 'Vormonat' : 'Vorquartal');
  const kpis = [
    { label: 'Einnahmen', now: o.income, before: c.income, invert: false },
    { label: 'Kosten (inkl. SVS)', now: o.expense, before: c.expense, invert: true },
    { label: 'Gewinn', now: o.profit, before: c.profit, invert: false },
  ];

  return (
    <div className="flex flex-col gap-4">
      <ScreenTitle eyebrow={`${f.householdName} · Wie läuft die Firma?`} title="Klickwerk" />
      <Segmented label="Zeitraum" value={gran} onChange={(g) => { setGran(g); setOffset(0); }}
        options={[{ value: 'monat', label: 'Monat' }, { value: 'quartal', label: 'Quartal' }, { value: 'jahr', label: 'Jahr' }]} />
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Davor" onClick={() => setOffset(offset - 1)} className="glass w-11 h-11 rounded-full flex items-center justify-center"><IconChevronLeft /></button>
        <div className="text-center">
          <div className="text-[22px] font-extrabold tracking-[-.02em]">{period.label}</div>
          {period.running ? <div className="text-[13px] text-ink-muted">läuft noch · bis heute</div>
            : offset !== 0 && <button type="button" onClick={() => setOffset(0)} className="text-[13px] text-link font-semibold">zurück zu jetzt</button>}
        </div>
        <button type="button" aria-label="Danach" disabled={offset >= 0} onClick={() => setOffset(offset + 1)} className="glass w-11 h-11 rounded-full flex items-center justify-center disabled:opacity-30"><IconChevronRight size={18} /></button>
      </div>
      {gran !== 'jahr' && (
        <Segmented label="Vergleich" value={mode} onChange={setMode}
          options={[{ value: 'vorperiode', label: `vs. ${gran === 'monat' ? 'Vormonat' : 'Vorquartal'}` }, { value: 'vorjahr', label: 'vs. Vorjahr' }]} />
      )}
      {error && <Card className="p-4 text-sm text-firma-light">Konnte die Firmenbuchungen nicht laden: {error}</Card>}

      <div className="grid gap-3 desk:grid-cols-[1.2fr_1fr] desk:items-start">
        <Card className="rounded-[26px] p-5 flex flex-col gap-3">
          <div className="text-sm font-semibold text-ink-muted">Gewinn {period.label}</div>
          {all === null ? <div className="skeleton h-[42px] w-[180px] rounded-xl" /> : (
            <div className={`text-[42px] font-extrabold tracking-[-.04em] leading-none num ${o.profit < 0 ? 'text-firma-light' : ''}`}>{eur(o.profit)}</div>
          )}
          {all !== null && hasCmpData && <div className="text-[14px]"><DeltaText now={o.profit} before={c.profit} /> <span className="text-ink-muted">vs. {cmp.label}</span></div>}
          {all !== null && !hasCmpData && <div className="text-[13px] text-ink-muted">Für {cmp.label} gibt es keine Firmenbuchungen zum Vergleichen.</div>}

          <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 gap-y-1.5 text-[14px] num items-baseline border-t border-white/[.1] pt-3">
            <span className="text-xs font-bold text-ink-muted" />
            <span className="text-xs font-bold text-ink-muted text-right">{period.short}</span>
            <span className="text-xs font-bold text-ink-muted text-right">{cmpLabel}</span>
            {kpis.map((k) => (
              <div key={k.label} className="contents">
                <span className="text-ink-muted">{k.label}</span>
                <span className="text-right font-semibold">{eur(k.now)}</span>
                <span className="text-right text-ink-muted">{hasCmpData ? eur(k.before) : '–'}</span>
                {hasCmpData && <span className="col-span-3 text-right text-xs -mt-1"><DeltaText now={k.now} before={k.before} invert={k.invert} /></span>}
              </div>
            ))}
            <span className="text-ink-muted">Marge</span>
            <span className="text-right font-semibold">{margin(o) === null ? '–' : `${margin(o)} %`}</span>
            <span className="text-right text-ink-muted">{hasCmpData && margin(c) !== null ? `${margin(c)} %` : '–'}</span>
          </div>
          {period.running && hasCmpData && <div className="text-[12px] text-ink-muted leading-relaxed">Fairer Vergleich: {cmp.label}, also gleich viele Tage wie bisher in {period.label}.</div>}
        </Card>

        <Card className="p-4 flex flex-col gap-2">
          <div className="text-[15px] font-bold">Gewinn im Verlauf</div>
          <div className="flex items-end gap-1.5 h-[120px]" role="list" aria-label="Gewinn je Periode">
            {history.map((h) => {
              const hgt = Math.max(2, (Math.abs(h.profit) / maxAbs) * (hasNeg ? 56 : 112));
              const sel = h.off === offset;
              return (
                <button key={h.p.from} type="button" role="listitem" onClick={() => setOffset(h.off)}
                  title={`${h.p.label}: Gewinn ${eur(h.profit)} · Einnahmen ${euro(h.income)} · Kosten ${euro(h.expense)}`}
                  aria-label={`${h.p.label}: Gewinn ${eur(h.profit)}`}
                  className="flex-1 h-full flex flex-col group">
                  <div className="flex-1 flex items-end">
                    {h.profit >= 0 && <div className={`w-full rounded-t-[4px] bg-plus ${h.empty ? 'opacity-15' : sel ? '' : 'opacity-45 group-hover:opacity-75'}`} style={{ height: hgt }} />}
                  </div>
                  {hasNeg && (
                    <div className="flex-1 flex items-start border-t border-white/20">
                      {h.profit < 0 && <div className={`w-full rounded-b-[4px] bg-firma-light ${sel ? '' : 'opacity-45 group-hover:opacity-75'}`} style={{ height: hgt }} />}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
          <div className="flex gap-1.5">
            {history.map((h) => <span key={h.p.from} className={`flex-1 text-center text-[10px] num ${h.off === offset ? 'text-ink font-bold' : 'text-ink-muted'}`}>{gran === 'monat' ? h.p.short.slice(0, 3) : h.p.short}</span>)}
          </div>
          <div className="text-[12px] text-ink-muted">Tippen springt zur Periode. Bis {all?.find((r) => r.source === 'bank')?.date ? 'zur Bankanbindung' : 'heute'} aus deinen Importen, danach live aus der Bank.</div>
        </Card>
      </div>

      {offset === 0 && (
        <Card className="p-4 flex flex-col gap-1.5 text-[14px] num">
          <div className="text-[15px] font-bold mb-1">Steuer-Topf</div>
          <div className="flex justify-between"><span className="text-ink-muted">Steht heute drin</span><span>{euro(reserveBalance)}</span></div>
          <div className="flex justify-between"><span className="text-ink-muted">Rücklage laut Plan ({period.months} × {euro(taxPerMonth)})</span><span>{euro(o.taxReserve)}</span></div>
          {reserveGap > 0 && <div className="text-[13px] text-firma-light leading-relaxed mt-1">Im Steuer-Topf fehlen {euro(reserveGap)} gegenüber dem Plan. Am besten monatlich {euro(taxPerMonth)} umbuchen und den Stand im Profil unter „Konten“ eintragen.</div>}
        </Card>
      )}

      {missing.length > 0 && (
        <Card className="overflow-hidden">
          <div className="px-4 pt-3.5 pb-1 text-[15px] font-bold">Fällig, aber nicht abgebucht</div>
          {missing.map((t) => (
            <div key={t.id} className="flex items-center gap-3 px-4 py-2.5 border-t border-white/[.08] text-[14px]">
              <span className="flex-1 min-w-0 truncate font-semibold">{t.title}</span>
              <span className="text-xs text-ink-muted">zuletzt {dayNum(lastSeen.get(t.id)!)}. {monthShort(lastSeen.get(t.id)!)}</span>
              <span className="num">−{euro(Math.abs(t.amount))}</span>
            </div>
          ))}
          <div className="px-4 py-2.5 border-t border-white/[.08] text-[13px] text-ink-muted">Monatliche Kosten, die seit über 35 Tagen nicht abgebucht wurden. Vielleicht ist eine Zahlung gescheitert oder etwas wurde gekündigt.</div>
        </Card>
      )}

      <TaxCard />

      <h2 className="eyebrow text-ink-muted mx-1 text-xs">Projekte · {period.label}{hasCmpData ? ` · Veränderung vs. ${cmpLabel}` : ''}</h2>
      <div className="grid gap-3 desk:grid-cols-2 desk:items-start">
        {o.projects.map((p) => <ProjectCard key={p.project} p={p} before={hasCmpData ? cmpByProject.get(p.project) || 0 : undefined} onOpen={openRow} />)}
        {all !== null && o.projects.length === 0 && <Card className="p-4 text-sm text-ink-muted">In diesem Zeitraum keine Firmenumsätze.</Card>}
      </div>

      <Card className="overflow-hidden">
        <div className="px-4 pt-3.5 pb-1 text-[15px] font-bold">Plan pro Monat</div>
        {plan.map(([project, g]) => (
          <div key={project} className="flex items-center gap-2 px-4 py-2.5 border-t border-white/[.08] text-[14px] num">
            <span className="flex-1 font-semibold">{project}</span>
            <span className="text-plus">{g.income > 0.5 ? `+${euro(g.income)}` : '–'}</span>
            <span className="w-[80px] text-right">{g.expense > 0.5 ? `−${euro(g.expense)}` : '–'}</span>
          </div>
        ))}
        <div className="px-4 py-2.5 border-t border-white/[.08] text-[13px] text-ink-muted">Plus Steuer-Rücklage {euro(taxPerMonth)} pro Monat.</div>
      </Card>

      {periodW.length > 0 && (
        <Card className="overflow-hidden">
          <div className="px-4 pt-3.5 pb-1 text-[15px] font-bold">Privatentnahmen</div>
          {periodW.map((w) => (
            <div key={w.id} className="flex items-center gap-3 px-4 py-2.5 border-t border-white/[.08]">
              <span className="text-xs text-ink-muted w-[52px] num">{dayNum(w.date)}. {monthShort(w.date)}</span>
              <span className="flex-1 text-[14px] truncate">{w.note || 'Entnahme'}</span>
              <span className="text-[14px] font-semibold num">{euro(w.amount)}</span>
              <button type="button" aria-label="Entnahme löschen" className="text-ink-faint hover:text-[#FF6961] min-h-[40px] px-1"
                onClick={async () => { await supabase.from('company_withdrawals').delete().eq('id', w.id); load(); }}><IconTrash size={16} /></button>
            </div>
          ))}
        </Card>
      )}

      <AssignSheet target={target} onClose={() => setTarget(null)} onSaved={() => load(true)} />
    </div>
  );
};
