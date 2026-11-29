import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useFinance } from '../app/FinanceContext';
import { companyOverview, type CompanyRow, type ProjectGroup } from '../core/firma';
import { monthKey } from '../core/forecast';
import { Card, FieldLabel, PrimaryButton, ScreenTitle, Segmented, Sheet } from '../ui/Glass';
import { IconChevronRight, IconTrash } from '../ui/icons';
import { dayNum, euro, monthShort, parseEuro } from '../ui/format';
import { AssignSheet, type AssignTarget } from './AssignSheet';
import { TaxCard } from './TaxCard';

type Period = 'monat' | '3m' | 'alle';
type Withdrawal = { id: string; date: string; amount: number; note: string | null };
const eur = (n: number) => `${n < 0 ? '−' : ''}${euro(Math.abs(n))}`;
const DIV: Record<string, number> = { monthly: 1, quarterly: 3, yearly: 12 };

const RowLine = ({ r, onOpen }: { r: CompanyRow; onOpen: (r: CompanyRow) => void }) => (
  <button type="button" onClick={() => onOpen(r)} className="w-full flex items-center gap-3 px-4 py-2 text-left border-t border-white/[.06] min-h-[44px]">
    <span className="text-xs text-ink-muted w-[52px] num">{dayNum(r.date)}. {monthShort(r.date)}</span>
    <span className="flex-1 min-w-0 text-[14px] truncate">{r.counterparty || r.category || 'Umsatz'}</span>
    <span className={`text-[14px] font-semibold num ${r.amount > 0 ? 'text-plus' : ''}`}>{r.amount > 0 ? '+' : '−'}{euro(Math.abs(r.amount))}</span>
  </button>
);

const ProjectCard = ({ p, onOpen }: { p: ProjectGroup; onOpen: (r: CompanyRow) => void }) => {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Card className="overflow-hidden">
      <div className="px-4 pt-3.5 pb-2 flex items-baseline gap-2">
        <span className="text-[16px] font-bold flex-1">{p.project}</span>
        <span className={`text-[16px] font-extrabold num ${p.result >= 0 ? 'text-plus' : 'text-firma-light'}`}>{eur(p.result)}</span>
      </div>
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

/** Firma: Firmentopf, Einnahmen nach Projekt, Privatentnahmen. */
export const Firma = () => {
  const f = useFinance();
  const [period, setPeriod] = useState<Period>('3m');
  const [rows, setRows] = useState<CompanyRow[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [firstDate, setFirstDate] = useState<string | null>(null);
  const [take, setTake] = useState(false);
  const [form, setForm] = useState({ amount: '', date: new Date().toISOString().slice(0, 10), note: '' });
  const [target, setTarget] = useState<AssignTarget | null>(null);

  const now = new Date();
  const from = period === 'monat' ? `${monthKey(now)}-01`
    : period === '3m' ? `${monthKey(new Date(now.getFullYear(), now.getMonth() - 2, 1))}-01`
      : firstDate || '2000-01-01';
  const months = period === 'monat' ? 1 : period === '3m' ? 3
    : firstDate ? Math.max(1, (now.getFullYear() - Number(firstDate.slice(0, 4))) * 12 + now.getMonth() - Number(firstDate.slice(5, 7)) + 2) : 1;

  const load = useCallback(async () => {
    const [b, w, first] = await Promise.all([
      supabase.from('bank_transactions').select('id, booking_date, amount, counterparty, category, project, kind_of, budget_id, ring, person_id, remittance')
        .not('project', 'is', null).neq('kind_of', 'transfer').neq('review_state', 'ignored').gte('booking_date', from).order('booking_date', { ascending: false }).limit(2000),
      supabase.from('company_withdrawals').select('id, date, amount, note').gte('date', from).order('date', { ascending: false }),
      supabase.from('bank_transactions').select('booking_date').order('booking_date').limit(1),
    ]);
    setRows((b.data || []).map((r: any) => ({ id: r.id, date: r.booking_date, amount: Number(r.amount), counterparty: r.counterparty, category: r.category, project: r.project, _raw: r })) as CompanyRow[]);
    setWithdrawals((w.data || []).map((r: any) => ({ ...r, amount: Number(r.amount) })));
    setFirstDate(first.data?.[0]?.booking_date ?? null);
  }, [from]);
  useEffect(() => { load(); }, [load]);

  // Steuer-Rücklage pro Monat aus dem Plan ("Rücklage Einkommensteuer")
  const taxPerMonth = f.tx.transactions.filter((t) => !t.generatedFrom && /rücklage (einkommensteuer|steuer)/i.test(t.title))
    .reduce((s, t) => s + Math.abs(t.amount) / (DIV[t.recurrence || 'monthly'] || 1), 0);
  const o = useMemo(() => companyOverview(rows, withdrawals, { taxReservePerMonth: taxPerMonth, months }), [rows, withdrawals, taxPerMonth, months]);
  const reserveBalance = f.accounts.balanceOf('steuer');
  const withdrawnImplicit = Math.max(0, o.profit - reserveBalance);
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
  const missing = f.tx.transactions.filter((t) => !t.generatedFrom && t.type === 'expense' && t.recurrence === 'monthly' && t.project
    && !/rücklage/i.test(t.title) && lastSeen.size > 0 && (() => {
      const seen = lastSeen.get(t.id);
      return !!seen && (Date.now() - Date.parse(seen)) / 86400000 > 35;
    })());

  // Plan pro Monat je Projekt
  const plan = useMemo(() => {
    const m = new Map<string, { income: number; expense: number }>();
    for (const t of f.tx.transactions) {
      if (t.generatedFrom || !t.project || !t.recurrence || t.recurrence === 'none' || /rücklage (einkommensteuer|steuer)/i.test(t.title)) continue;
      const g = m.get(t.project) || { income: 0, expense: 0 };
      const v = Math.abs(t.amount) / (DIV[t.recurrence] || 1);
      if (t.type === 'income') g.income += v; else g.expense += v;
      m.set(t.project, g);
    }
    return [...m.entries()].sort((a, b) => b[1].income - a[1].income);
  }, [f.tx.transactions]);

  const openRow = (r: CompanyRow) => {
    const raw = (r as any)._raw;
    setTarget({ id: r.id, bookingDate: r.date, amount: r.amount, counterparty: r.counterparty, remittance: raw?.remittance ?? null,
      kind: raw?.kind_of, budgetId: raw?.budget_id, category: r.category, ring: raw?.ring, personId: raw?.person_id, project: r.project });
  };

  const saveWithdrawal = async () => {
    const a = parseEuro(form.amount);
    if (!(a > 0)) return;
    await supabase.from('company_withdrawals').insert({ amount: a, date: form.date, note: form.note.trim() || null, family_id: f.family.userFamilyId });
    setForm({ amount: '', date: new Date().toISOString().slice(0, 10), note: '' });
    setTake(false);
    load();
  };

  return (
    <div className="flex flex-col gap-4">
      <ScreenTitle eyebrow={`${f.householdName} · Klickwerk`} title="Firma" />
      <Segmented label="Zeitraum" value={period} onChange={setPeriod}
        options={[{ value: 'monat', label: 'Dieser Monat' }, { value: '3m', label: '3 Monate' }, { value: 'alle', label: 'Seit Bankanbindung' }]} />

      <div className="grid gap-3 desk:grid-cols-[1.2fr_1fr] desk:items-start">
        <Card className="rounded-[26px] p-5 flex flex-col gap-3">
          <div className="text-sm font-semibold text-ink-muted">Gewinn im Zeitraum</div>
          <div className={`text-[42px] font-extrabold tracking-[-.04em] leading-none num ${o.profit < 0 ? 'text-firma-light' : ''}`}>{eur(o.profit)}</div>
          <div className="flex flex-col gap-1 text-[14px] num">
            <div className="flex justify-between"><span className="text-ink-muted">Einnahmen</span><span className="text-plus">+{euro(o.income)}</span></div>
            <div className="flex justify-between"><span className="text-ink-muted">Firmenkosten (inkl. SVS)</span><span>−{euro(o.expense)}</span></div>
            <div className="flex justify-between border-t border-white/[.1] pt-1"><span className="text-ink-muted">Bereits privat entnommen</span><span>{euro(withdrawnImplicit)}</span></div>
            <div className="flex justify-between"><span className="text-ink-muted">Rücklagen-Konto (Steuer-Topf)</span><span>{euro(reserveBalance)}</span></div>
            <div className="flex justify-between"><span className="text-ink-muted">Rücklage laut Plan ({months} × {euro(taxPerMonth)})</span><span>{euro(o.taxReserve)}</span></div>
          </div>
          {reserveGap > 0 && (
            <div className="text-[13px] text-firma-light leading-relaxed">Auf dem Rücklagen-Konto fehlen {euro(reserveGap)} gegenüber dem Plan. Am besten monatlich {euro(taxPerMonth)} in den Steuer-Topf umbuchen und den Stand im Profil unter „Konten & Töpfe“ eintragen.</div>
          )}
          <div className="text-[13px] text-ink-muted leading-relaxed">Alles läuft über ein Konto. Was vom Gewinn nicht auf dem Rücklagen-Konto liegt, ist privat verbraucht worden.</div>
        </Card>

        <Card className="overflow-hidden">
          <div className="px-4 pt-3.5 pb-1 text-[15px] font-bold">Plan pro Monat</div>
          {plan.map(([project, g]) => (
            <div key={project} className="flex items-center gap-2 px-4 py-2.5 border-t border-white/[.08] text-[14px] num">
              <span className="flex-1 font-semibold">{project}</span>
              <span className="text-plus">+{euro(g.income)}</span>
              <span className="w-[80px] text-right">−{euro(g.expense)}</span>
            </div>
          ))}
          <div className="px-4 py-2.5 border-t border-white/[.08] text-[13px] text-ink-muted">Plus Steuer-Rücklage {euro(taxPerMonth)} pro Monat.</div>
        </Card>
      </div>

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

      <h2 className="eyebrow text-ink-muted mx-1 text-xs">Projekte · echte Umsätze aus der Bank</h2>
      <div className="grid gap-3 desk:grid-cols-2 desk:items-start">
        {o.projects.map((p) => <ProjectCard key={p.project} p={p} onOpen={openRow} />)}
        {o.projects.length === 0 && <Card className="p-4 text-sm text-ink-muted">In diesem Zeitraum keine Firmenumsätze.</Card>}
      </div>

      {withdrawals.length > 0 && (
        <Card className="overflow-hidden">
          <div className="px-4 pt-3.5 pb-1 text-[15px] font-bold">Privatentnahmen</div>
          {withdrawals.map((w) => (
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

      <Sheet open={take} onClose={() => setTake(false)} title="Privat entnehmen"
        actions={<button type="button" disabled={!(parseEuro(form.amount) > 0)} onClick={saveWithdrawal} className="text-link font-bold text-[16px] min-h-[44px] disabled:opacity-40">Sichern</button>}>
        <label><FieldLabel>Betrag</FieldLabel>
          <input className="field num" inputMode="decimal" autoFocus placeholder="z. B. 300" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></label>
        <label><FieldLabel>Datum</FieldLabel>
          <input className="field" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} /></label>
        <label><FieldLabel>Wofür (optional)</FieldLabel>
          <input className="field" placeholder="z. B. Autoreparatur" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
        <div className="text-[13px] text-ink-muted mx-1">Das Geld bleibt auf demselben Konto. Die Entnahme sagt nur: Dieser Teil gehört jetzt dem Haushalt. So weißt du immer, was die Firma noch hat, und hast die Summe für die Steuer parat.</div>
        {parseEuro(form.amount) > o.available && <div className="text-[13px] text-firma-light mx-1">Das ist mehr, als im Firmentopf frei ist. Dann greifst du die Steuer-Rücklage an.</div>}
      </Sheet>

      <AssignSheet target={target} onClose={() => setTarget(null)} onSaved={load} />
    </div>
  );
};
