import { useEffect, useMemo, useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { loadYearRows } from '../app/historyImport';
import { availableYears, yearSummary, type CategoryLine, type YearRow } from '../core/years';
import { Card, ScreenTitle, Segmented } from '../ui/Glass';
import { IconChevronRight } from '../ui/icons';
import { dayNum, euro, monthShort } from '../ui/format';

const MONTHS = ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
const eur = (n: number) => `${n < 0 ? '−' : ''}${euro(Math.abs(Math.round(n)))}`;
const change = (now: number, before: number | null | undefined) =>
  before === null || before === undefined || before <= 0 ? null : Math.round(((now - before) / before) * 100);

const Delta = ({ now, before, goodUp }: { now: number; before: number | null | undefined; goodUp: boolean }) => {
  const p = change(now, before);
  if (p === null) return <span className="text-ink-muted">kein Vorjahr</span>;
  const good = p === 0 ? null : (p > 0) === goodUp;
  return <span className={good === null ? 'text-ink-muted' : good ? 'text-plus' : 'text-firma-light'}>{p > 0 ? '+' : ''}{p} % zum Vorjahr</span>;
};

const CategoryRow = ({ c, max }: { c: CategoryLine; max: number }) => {
  const [open, setOpen] = useState(false);
  const p = change(c.perMonth, c.prevPerMonth);
  const goodUp = c.group === 'einnahme';
  return (
    <div className="border-t border-white/[.08] first:border-t-0">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="w-full text-left px-4 py-2.5 flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <span className="flex-1 text-[15px] font-semibold truncate">{c.category}</span>
          <span className="text-[15px] font-bold num">{eur(c.total)}</span>
          <IconChevronRight className={`text-ink-faint transition-transform ${open ? 'rotate-90' : ''}`} />
        </div>
        <div className="h-[5px] rounded-full bg-white/[.08] overflow-hidden">
          <div className="h-full rounded-full" style={{ width: `${Math.max(2, (c.total / Math.max(1, max)) * 100)}%`, background: goodUp ? '#30D158' : 'rgba(255,255,255,.55)' }} />
        </div>
        <div className="text-xs text-ink-muted num flex gap-x-2 flex-wrap">
          <span>Ø {eur(c.perMonth)}/Monat</span>
          {c.prevPerMonth !== null && <span>· Vorjahr Ø {eur(c.prevPerMonth)}</span>}
          {p !== null && p !== 0 && <span className={(p > 0) === goodUp ? 'text-plus' : 'text-firma-light'}>· {p > 0 ? '+' : ''}{p} %</span>}
          <span>· {c.rows.length} Buchungen</span>
        </div>
      </button>
      {open && c.rows.map((r) => (
        <div key={r.id} className="flex items-center gap-3 px-4 py-2 border-t border-white/[.05] text-[14px]">
          <span className="text-xs text-ink-muted w-[52px] num">{dayNum(r.date)}. {monthShort(r.date)}</span>
          <span className="flex-1 min-w-0 truncate">{r.counterparty || '–'}</span>
          <span className="text-xs text-ink-faint hidden tab:inline">{r.account}</span>
          <span className={`num font-semibold ${r.amount > 0 ? 'text-plus' : ''}`}>{r.amount > 0 ? '+' : '−'}{euro(Math.abs(r.amount))}</span>
        </div>
      ))}
    </div>
  );
};

/** Jahre: Jahresübersicht aus importierten Kontoauszügen und Bankdaten. */
export const Jahre = ({ goProfil, embedded }: { goProfil: () => void; embedded?: boolean }) => {
  const f = useFinance();
  const [rows, setRows] = useState<YearRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [year, setYear] = useState<string>('');
  const [art, setArt] = useState<'ausgabe' | 'einnahme'>('ausgabe');
  const [area, setArea] = useState<'alle' | 'privat' | 'firma'>('alle');

  useEffect(() => {
    loadYearRows().then(({ rows }) => { setRows(rows); const ys = availableYears(rows); setYear(ys[ys.length - 1] || ''); }).catch((e) => setError((e as Error).message));
  }, []);

  const years = useMemo(() => (rows ? availableYears(rows) : []), [rows]);
  const s = useMemo(() => (rows && year ? yearSummary(rows, year) : null), [rows, year]);
  const missing = s ? MONTHS.map((m, i) => ({ m, key: `${year}-${String(i + 1).padStart(2, '0')}` })).filter((x) => !s.months.includes(x.key) && x.key <= new Date().toISOString().slice(0, 7)) : [];
  const cats = s ? s.categories.filter((c) => c.group === art && (area === 'alle' || c.area === area)) : [];
  const maxMonth = s ? Math.max(1, ...s.monthly.map((m) => Math.max(m.income, m.expense))) : 1;

  if (error) return <Card className="p-4 text-sm text-firma-light">Die Jahre konnten nicht geladen werden: {error}</Card>;
  if (!rows) return <div className="text-ink-muted text-sm p-4">Jahre werden geladen …</div>;
  if (!years.length || !s) {
    return (
      <div className="flex flex-col gap-3">
        {!embedded && <ScreenTitle eyebrow={f.householdName} title="Jahre" />}
        <Card className="p-5 flex flex-col gap-3">
          <div className="text-[15px]">Noch keine Kontoauszüge importiert. Lade im Profil unter „Kontoverlauf importieren“ CSV-Exporte hoch, dann entsteht hier die Jahresübersicht.</div>
          <button type="button" onClick={goProfil} className="text-link font-semibold self-start min-h-[44px]">Zum Import</button>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {!embedded && <ScreenTitle eyebrow={`${f.householdName} · Jahresübersicht`} title="Jahre" />}
      <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1" role="radiogroup" aria-label="Jahr">
        {years.map((y) => (
          <button key={y} type="button" role="radio" aria-checked={y === year} onClick={() => setYear(y)}
            className={`min-h-[40px] px-4 rounded-full text-sm font-bold ${y === year ? 'bg-white/90 text-black' : 'glass text-ink'}`}>{y}</button>
        ))}
      </div>

      <div className="grid gap-3 grid-cols-1 tab:grid-cols-3">
        <Card className="p-4"><div className="text-xs font-bold text-plus">Einnahmen</div>
          <div className="text-[26px] font-extrabold num">{eur(s.income)}</div>
          <div className="text-xs num text-ink-muted">Ø {eur(s.perMonth.income)}/Monat · <Delta now={s.perMonth.income} before={s.prev?.income} goodUp /></div></Card>
        <Card className="p-4"><div className="text-xs font-bold text-ink-muted">Ausgaben</div>
          <div className="text-[26px] font-extrabold num">{eur(s.expense)}</div>
          <div className="text-xs num text-ink-muted">Ø {eur(s.perMonth.expense)}/Monat · <Delta now={s.perMonth.expense} before={s.prev?.expense} goodUp={false} /></div></Card>
        <Card className="p-4"><div className="text-xs font-bold text-ink-muted">Übrig</div>
          <div className={`text-[26px] font-extrabold num ${s.income - s.expense >= 0 ? 'text-plus' : 'text-firma-light'}`}>{eur(s.income - s.expense)}</div>
          <div className="text-xs num text-ink-muted">Ø {eur(s.perMonth.rest)}/Monat{s.prev ? ` · Vorjahr Ø ${eur(s.prev.rest)}` : ''}</div></Card>
      </div>

      <Card className="p-4 flex flex-wrap gap-x-6 gap-y-1 text-[14px] num">
        <span><span className="text-ink-muted">Firma:</span> {eur(s.firmaIncome)} rein · {eur(s.firmaExpense)} Kosten · <b>{eur(s.firmaIncome - s.firmaExpense)}</b> Ergebnis</span>
        <span><span className="text-ink-muted">Privat:</span> {eur(s.income - s.firmaIncome)} rein · {eur(s.expense - s.firmaExpense)} raus</span>
      </Card>

      <Card className="p-4 flex flex-col gap-2">
        <div className="text-[15px] font-bold">Monat für Monat</div>
        <div className="grid grid-cols-12 gap-1 items-end h-[140px]" role="img" aria-label={`Einnahmen und Ausgaben je Monat ${year}`}>
          {s.monthly.map((m, i) => (
            <div key={m.key} className="flex items-end justify-center gap-[2px] h-full" title={`${MONTHS[i]}: ${eur(m.income)} rein, ${eur(m.expense)} raus`}>
              <div className="w-1/2 max-w-[12px] rounded-t bg-plus/80" style={{ height: `${(m.income / maxMonth) * 100}%` }} />
              <div className="w-1/2 max-w-[12px] rounded-t bg-white/50" style={{ height: `${(m.expense / maxMonth) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-12 gap-1 text-[12px] text-ink-muted text-center">{MONTHS.map((m) => <span key={m}>{m}</span>)}</div>
        <div className="text-xs text-ink-muted flex gap-3"><span><i className="inline-block w-2.5 h-2.5 rounded-sm bg-plus/80 mr-1 align-[-1px]" />rein</span><span><i className="inline-block w-2.5 h-2.5 rounded-sm bg-white/50 mr-1 align-[-1px]" />raus</span></div>
      </Card>

      <div className="flex flex-wrap gap-2 items-center">
        <div className="w-[220px]"><Segmented label="Art" value={art} onChange={setArt} options={[{ value: 'ausgabe', label: 'Ausgaben' }, { value: 'einnahme', label: 'Einnahmen' }]} /></div>
        <div className="w-[260px]"><Segmented label="Bereich" value={area} onChange={setArea} options={[{ value: 'alle', label: 'Alle' }, { value: 'privat', label: 'Privat' }, { value: 'firma', label: 'Firma' }]} /></div>
      </div>
      <Card className="overflow-hidden">
        {cats.map((c) => <CategoryRow key={`${c.group}|${c.category}`} c={c} max={cats[0]?.total || 1} />)}
        {cats.length === 0 && <div className="p-4 text-sm text-ink-muted">Keine Buchungen in dieser Auswahl.</div>}
      </Card>

      <Card className="p-4 flex flex-col gap-1.5 text-[13px] text-ink-muted">
        <div className="text-[14px] font-bold text-ink">Datenlage {year}</div>
        {s.accounts.map((a) => <div key={a.account}>{a.account}: {a.months.length} {a.months.length === 1 ? 'Monat' : 'Monate'} mit Buchungen</div>)}
        {missing.length > 0 && <div className="text-firma-light">Ohne Buchungen: {missing.map((x) => x.m).join(', ')}. Ein Export dieser Monate macht das Jahr vollständig.</div>}
        <div>Umbuchungen zwischen euren Konten sind herausgerechnet. „Ø pro Monat“ teilt durch die Monate mit Buchungen.</div>
      </Card>
    </div>
  );
};
