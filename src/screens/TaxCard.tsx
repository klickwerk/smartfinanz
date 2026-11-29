import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useFinance } from '../app/FinanceContext';
import { loadYearRows } from '../app/historyImport';
import { estimateTax } from '../core/tax';
import type { YearRow } from '../core/years';
import { Card, FieldLabel, Segmented, Sheet } from '../ui/Glass';
import { euro, parseEuro } from '../ui/format';

type Settings = { id?: string; employment_taxable: number; withheld_tax: number; familienbonus: number; reserve_rate: number };
const DEFAULTS: Settings = { employment_taxable: 0, withheld_tax: 0, familienbonus: 0, reserve_rate: 0.4 };

/** Firma → Steuer & SVS: was 2026 voraussichtlich nachzuzahlen ist und wie viel monatlich zurückgelegt werden sollte. */
export const TaxCard = () => {
  const f = useFinance();
  const year = new Date().getFullYear();
  const [rows, setRows] = useState<YearRow[] | null>(null);
  const [s, setS] = useState<Settings>(DEFAULTS);
  const [edit, setEdit] = useState(false);
  const [form, setForm] = useState({ lohn: '', lst: '', fb: 'voll' as 'voll' | 'halb' | 'kein', quote: '40' });

  useEffect(() => {
    loadYearRows().then(({ rows }) => setRows(rows.filter((r) => r.date.startsWith(String(year)))));
    supabase.from('tax_settings').select('*').eq('year', year).maybeSingle().then(({ data }) => {
      if (data) setS({ id: data.id, employment_taxable: Number(data.employment_taxable), withheld_tax: Number(data.withheld_tax), familienbonus: Number(data.familienbonus), reserve_rate: Number(data.reserve_rate) });
    });
  }, [year]);

  const calc = useMemo(() => {
    if (!rows) return null;
    const firma = rows.filter((r) => r.area === 'firma' && r.group !== 'transfer');
    const income = firma.filter((r) => r.group === 'einnahme').reduce((a, r) => a + r.amount, 0);
    const costs = firma.filter((r) => r.group === 'ausgabe').reduce((a, r) => a - r.amount, 0);
    const svsPaid = firma.filter((r) => /svs/i.test(r.category)).reduce((a, r) => a - r.amount, 0);
    const now = new Date();
    const monthsDone = now.getMonth() + now.getDate() / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    // Hochrechnung aufs ganze Jahr: Schnitt der letzten drei Monate für den Rest
    const since = new Date(now.getFullYear(), now.getMonth() - 3, now.getDate()).toISOString().slice(0, 10);
    const recent = firma.filter((r) => r.date >= since).reduce((a, r) => a + (r.group === 'einnahme' ? r.amount : r.amount), 0);
    const profitSoFar = income - costs;
    const profit = profitSoFar + Math.max(0, recent / 3) * Math.max(0, 12 - monthsDone);
    const est = estimateTax({ employmentTaxable: s.employment_taxable, withheldTax: s.withheld_tax, profit, svsPaid, familienbonus: s.familienbonus });
    return { income, costs, profitSoFar, profit, svsPaid, est };
  }, [rows, s]);

  const reserve = f.accounts.balanceOf('steuer');
  const gap = calc ? Math.max(0, calc.est.total - reserve) : 0;
  const dueMonths = Math.max(1, (year + 1 - new Date().getFullYear()) * 12 + 6 - new Date().getMonth()); // grob bis Mitte nächsten Jahres
  const firmPerMonth = calc ? calc.income / Math.max(1, new Date().getMonth() + 1) : 0;

  const open = () => {
    setForm({ lohn: String(s.employment_taxable || ''), lst: String(s.withheld_tax || ''), fb: s.familienbonus >= 1900 ? 'voll' : s.familienbonus > 0 ? 'halb' : 'kein', quote: String(Math.round(s.reserve_rate * 100)) });
    setEdit(true);
  };
  const save = async () => {
    const next = { year, employment_taxable: parseEuro(form.lohn) || 0, withheld_tax: parseEuro(form.lst) || 0, familienbonus: form.fb === 'voll' ? 2000 : form.fb === 'halb' ? 1000 : 0, reserve_rate: Math.min(1, Math.max(0, (parseEuro(form.quote) || 40) / 100)), family_id: f.family.userFamilyId };
    const { data } = await supabase.from('tax_settings').upsert(next, { onConflict: 'created_by,year' }).select('*').single();
    if (data) setS({ id: data.id, ...next });
    setEdit(false);
  };

  return (
    <Card className="p-5 flex flex-col gap-3">
      <div className="flex items-baseline gap-2">
        <span className="text-[16px] font-bold flex-1">Steuer & SVS {year}</span>
        <button type="button" onClick={open} className="text-link text-[14px] font-semibold min-h-[40px]">Angaben</button>
      </div>
      {!calc ? <div className="text-sm text-ink-muted">Wird berechnet …</div> : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div><div className="text-xs font-bold text-ink-muted">Einkommensteuer</div>
              <div className={`text-[24px] font-extrabold num ${calc.est.nachzahlung > 0 ? 'text-firma-light' : 'text-plus'}`}>{calc.est.nachzahlung > 0 ? '−' : '+'}{euro(Math.abs(calc.est.nachzahlung))}</div>
              <div className="text-xs text-ink-muted">{calc.est.nachzahlung > 0 ? 'Nachzahlung' : 'Gutschrift'}, mit dem Bescheid {year + 1}</div></div>
            <div><div className="text-xs font-bold text-ink-muted">SVS-Nachbemessung</div>
              <div className="text-[24px] font-extrabold num text-firma-light">−{euro(calc.est.svsNachzahlung)}</div>
              <div className="text-xs text-ink-muted">meist 2–3 Jahre später</div></div>
          </div>
          <div className="flex flex-col gap-1 text-[14px] num">
            <div className="flex justify-between"><span className="text-ink-muted">Firmengewinn bisher</span><span>{euro(calc.profitSoFar)}</span></div>
            <div className="flex justify-between"><span className="text-ink-muted">Hochgerechnet aufs Jahr</span><span>{euro(calc.profit)}</span></div>
            <div className="flex justify-between"><span className="text-ink-muted">Lohn (steuerpflichtig, laut Angaben)</span><span>{euro(s.employment_taxable)}</span></div>
            <div className="flex justify-between"><span className="text-ink-muted">Gewinnfreibetrag 15 %</span><span>−{euro(calc.est.profitFreibetrag)}</span></div>
            <div className="flex justify-between"><span className="text-ink-muted">Familienbonus Plus</span><span>−{euro(s.familienbonus)}</span></div>
            <div className="flex justify-between"><span className="text-ink-muted">SVS schon bezahlt</span><span>{euro(calc.svsPaid)}</span></div>
            <div className="flex justify-between font-semibold border-t border-white/[.1] pt-1"><span>Zusammen zurücklegen</span><span>{euro(calc.est.total)}</span></div>
            <div className="flex justify-between"><span className="text-ink-muted">Im Steuer-Topf</span><span>{euro(reserve)}</span></div>
            <div className={`flex justify-between font-semibold ${gap > 0 ? 'text-firma-light' : 'text-plus'}`}><span>{gap > 0 ? 'Fehlt noch' : 'Gedeckt'}</span><span>{euro(gap)}</span></div>
          </div>
          <div className="glass-inset rounded-2xl px-3.5 py-3 text-[14px] leading-relaxed">
            <b>Was tun:</b> {Math.round(s.reserve_rate * 100)} % jeder Firmeneinnahme sofort in den Steuer-Topf. Das sind bei deinem Schnitt rund <b className="num">{euro(firmPerMonth * s.reserve_rate)}</b> im Monat.
            {gap > 0 && <> Für die Lücke bis Mitte {year + 1} zusätzlich ca. <b className="num">{euro(gap / dueMonths)}</b> pro Monat.</>}
          </div>
          <div className="text-[12px] text-ink-muted leading-relaxed">Grobe Schätzung mit gerundetem Tarif {year}, keine Steuerberatung. Sonderzahlungen (Urlaubs- und Weihnachtsgeld) sind über die Lohnverrechnung schon versteuert. Den Lohn findest du am Jahreslohnzettel (L16), Kennzahl 245 abzüglich Sonderzahlungen.</div>
        </>
      )}

      <Sheet open={edit} onClose={() => setEdit(false)} title={`Angaben ${year}`}
        actions={<button type="button" onClick={save} className="text-link font-bold text-[16px] min-h-[44px]">Sichern</button>}>
        <label><FieldLabel>Lohn steuerpflichtig im Jahr (nach SV, ohne Sonderzahlungen)</FieldLabel>
          <input className="field num" inputMode="decimal" value={form.lohn} placeholder="z. B. 22.200" onChange={(e) => setForm({ ...form, lohn: e.target.value })} /></label>
        <label><FieldLabel>Einbehaltene Lohnsteuer im Jahr</FieldLabel>
          <input className="field num" inputMode="decimal" value={form.lst} placeholder="z. B. 1.100" onChange={(e) => setForm({ ...form, lst: e.target.value })} /></label>
        <div><FieldLabel>Familienbonus Plus (Finn)</FieldLabel>
          <Segmented label="Familienbonus" value={form.fb} onChange={(fb) => setForm({ ...form, fb })}
            options={[{ value: 'voll', label: 'ganz' }, { value: 'halb', label: 'halb' }, { value: 'kein', label: 'keiner' }]} /></div>
        <label><FieldLabel>Rücklage in % jeder Firmeneinnahme</FieldLabel>
          <input className="field num" inputMode="decimal" value={form.quote} onChange={(e) => setForm({ ...form, quote: e.target.value })} /></label>
      </Sheet>
    </Card>
  );
};
