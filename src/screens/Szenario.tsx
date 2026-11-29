import { useMemo, useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { monthKey } from '../core/forecast';
import { runScenario, type ScenarioChange } from '../core/scenario';
import { Card, FieldLabel, Segmented } from '../ui/Glass';
import { IconTrash } from '../ui/icons';
import { euro, parseEuro } from '../ui/format';

type Art = 'einmalig_aus' | 'einmalig_ein' | 'monatlich_aus' | 'monatlich_ein' | 'einnahme_weg' | 'kann';
const ART: { value: Art; label: string }[] = [
  { value: 'einmalig_aus', label: 'Einmalige Ausgabe' },
  { value: 'monatlich_aus', label: 'Neue monatliche Ausgabe' },
  { value: 'einmalig_ein', label: 'Einmalige Einnahme' },
  { value: 'monatlich_ein', label: 'Neue monatliche Einnahme' },
  { value: 'einnahme_weg', label: 'Einnahme fällt weg / ändert sich' },
  { value: 'kann', label: 'Kann-Ring kürzen' },
];
const eur = (n: number) => `${n < 0 ? '−' : ''}${euro(Math.abs(n))}`;
const monthLabel = (k: string) => new Date(`${k}-01T00:00:00`).toLocaleDateString('de-AT', { month: 'short', year: '2-digit' });

/** Zukunft → Was wäre wenn: Änderungen durchspielen, 12 Monate mit und ohne. */
export const Szenario = () => {
  const f = useFinance();
  const today = useMemo(() => new Date(), []);
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => monthKey(new Date(today.getFullYear(), today.getMonth() + i, 1))), [today]);
  const incomes = useMemo(() => [...new Set(f.tx.allTransactions.filter((t) => !t.generatedFrom && t.type === 'income' && t.recurrence && t.recurrence !== 'none').map((t) => t.title))], [f.tx.allTransactions]);
  const [changes, setChanges] = useState<ScenarioChange[]>([]);
  const [art, setArt] = useState<Art>('einmalig_aus');
  const [form, setForm] = useState({ titel: '', betrag: '', monat: months[1], match: incomes[0] || '', prozent: '50' });
  const [len, setLen] = useState<'6' | '12'>('12');

  const add = () => {
    const betrag = parseEuro(form.betrag);
    const titel = form.titel.trim() || ART.find((a) => a.value === art)!.label;
    let c: ScenarioChange | null = null;
    if (art === 'einmalig_aus' || art === 'einmalig_ein') c = betrag > 0 ? { type: 'einmalig', titel, betrag, art: art === 'einmalig_ein' ? 'income' : 'expense', monat: form.monat } : null;
    if (art === 'monatlich_aus' || art === 'monatlich_ein') c = betrag > 0 ? { type: 'neu_monatlich', titel, betrag, art: art === 'monatlich_ein' ? 'income' : 'expense', ab: form.monat } : null;
    if (art === 'einnahme_weg') c = form.match ? { type: 'einnahme_aendern', match: form.match, ab: form.monat, ...(betrag > 0 ? { neuerBetrag: betrag } : {}) } : null;
    if (art === 'kann') c = { type: 'ring_kuerzen', ring: 'kann', ab: form.monat, prozent: Math.min(100, Math.max(1, Number(form.prozent) || 50)) };
    if (!c) return;
    setChanges([...changes, c]);
    setForm({ ...form, titel: '', betrag: '' });
  };

  const r = useMemo(() => runScenario({
    transactions: f.tx.allTransactions, changes, today, months: Number(len),
    startBalance: f.forecastInput.balances.konto, reserves: f.forecastInput.balances.notgroschen,
  }), [f.tx.allTransactions, changes, today, len, f.forecastInput.balances]);
  const hasBalance = f.forecastInput.balances.konto !== null;
  const diff = (r.endBalance ?? 0) - (r.baselineEndBalance ?? 0);
  const minM = r.months.reduce((m, x) => (x.balance !== null && (m === null || x.balance < m.balance!) ? x : m), null as null | typeof r.months[number]);
  const maxAbs = Math.max(1, ...r.months.map((m) => Math.abs(m.balance ?? m.rest)), ...r.baseline.map((m) => Math.abs(m.balance ?? m.rest)));

  return (
    <div className="flex flex-col gap-3">
      <Card className="p-4 flex flex-col gap-3">
        <div className="text-[16px] font-bold">Was wäre wenn …?</div>
        <label><FieldLabel>Was ändert sich?</FieldLabel>
          <select className="field" value={art} onChange={(e) => setArt(e.target.value as Art)}>
            {ART.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select></label>
        {art === 'einnahme_weg' ? (
          <label><FieldLabel>Welche Einnahme?</FieldLabel>
            <select className="field" value={form.match} onChange={(e) => setForm({ ...form, match: e.target.value })}>
              {incomes.map((i) => <option key={i} value={i}>{i}</option>)}
            </select></label>
        ) : art !== 'kann' && (
          <label><FieldLabel>Wofür (optional)</FieldLabel>
            <input className="field" value={form.titel} placeholder="z. B. Neues Auto, Urlaub, Nebenjob" onChange={(e) => setForm({ ...form, titel: e.target.value })} /></label>
        )}
        <div className="grid grid-cols-2 gap-3">
          {art === 'kann' ? (
            <label><FieldLabel>Um wie viel %</FieldLabel>
              <input className="field num" inputMode="numeric" value={form.prozent} onChange={(e) => setForm({ ...form, prozent: e.target.value })} /></label>
          ) : (
            <label><FieldLabel>{art === 'einnahme_weg' ? 'Neuer Betrag (leer = fällt weg)' : 'Betrag'}</FieldLabel>
              <input className="field num" inputMode="decimal" value={form.betrag} placeholder="z. B. 500" onChange={(e) => setForm({ ...form, betrag: e.target.value })} /></label>
          )}
          <label><FieldLabel>{art.startsWith('einmalig') ? 'Im Monat' : 'Ab Monat'}</FieldLabel>
            <select className="field" value={form.monat} onChange={(e) => setForm({ ...form, monat: e.target.value })}>
              {months.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            </select></label>
        </div>
        <button type="button" onClick={add} className="min-h-[46px] rounded-2xl bg-white/90 text-black font-bold">Durchspielen</button>
        {changes.length > 0 && (
          <div className="flex flex-col gap-1">
            {r.applied.map((a, i) => (
              <div key={i} className="flex items-center gap-2 text-[14px]">
                <span className="flex-1">{a}</span>
                <button type="button" aria-label="Änderung entfernen" onClick={() => setChanges(changes.filter((_, j) => j !== i))} className="text-ink-faint hover:text-[#FF6961] min-h-[36px] px-1"><IconTrash size={15} /></button>
              </div>
            ))}
          </div>
        )}
      </Card>

      {changes.length > 0 && (
        <Card className="rounded-[26px] p-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <div className="text-sm font-semibold text-ink-muted flex-1">{hasBalance ? `Konto in ${len} Monaten` : `Übrig in ${len} Monaten (ohne Kontostand)`}</div>
            <div className="w-[150px]"><Segmented label="Dauer" value={len} onChange={setLen} options={[{ value: '6', label: '6 M' }, { value: '12', label: '12 M' }]} /></div>
          </div>
          {hasBalance ? (
            <>
              <div className={`text-[40px] font-extrabold tracking-[-.04em] leading-none num ${(r.endBalance ?? 0) < 0 ? 'text-firma-light' : ''}`}>{eur(r.endBalance ?? 0)}</div>
              <div className="text-[14px] num"><span className={diff < 0 ? 'text-firma-light font-semibold' : 'text-plus font-semibold'}>{diff < 0 ? '▼ ' : '▲ +'}{eur(diff)}</span> <span className="text-ink-muted">gegenüber ohne Änderung ({eur(r.baselineEndBalance ?? 0)})</span></div>
              <div className={`text-[14px] ${r.firstShortMonth ? 'text-firma-light' : 'text-plus'}`}>
                {r.firstShortMonth ? `Achtung: Ab ${monthLabel(r.firstShortMonth)} reicht das Konto nicht mehr.` : `Das Konto bleibt im Plus${minM ? `, am knappsten im ${monthLabel(minM.key)} mit ${eur(minM.balance!)}` : ''}.`}
              </div>
              {r.autonomyMonths !== null && <div className="text-[13px] text-ink-muted">Polster reicht damit {r.autonomyMonths.toLocaleString('de-AT', { maximumFractionDigits: 1 })} Monate für den Muss-Ring.</div>}
            </>
          ) : <div className="text-[14px] text-ink-muted">Trag im Profil deinen Kontostand ein, dann siehst du den Verlauf des Kontos.</div>}

          <div className="flex flex-col gap-1 mt-1" role="table" aria-label="Monat für Monat">
            <div className="grid grid-cols-[52px_1fr_auto] gap-2 text-xs font-bold text-ink-muted" role="row">
              <span>Monat</span><span>{hasBalance ? 'Konto am Monatsende' : 'Übrig'}</span><span className="text-right">mit / ohne</span>
            </div>
            {r.months.map((m, i) => {
              const v = hasBalance ? m.balance! : m.rest;
              const b = hasBalance ? r.baseline[i].balance! : r.baseline[i].rest;
              return (
                <div key={m.key} className="grid grid-cols-[52px_1fr_auto] gap-2 items-center text-[13px] num" role="row">
                  <span className="text-ink-muted">{monthLabel(m.key)}</span>
                  <span className="relative h-3 rounded-full bg-white/[.06]" aria-hidden>
                    <span className="absolute left-0 top-0 h-full rounded-full bg-white/20" style={{ width: `${Math.max(0, b) / maxAbs * 100}%` }} />
                    <span className={`absolute left-0 top-[3px] h-1.5 rounded-full ${v < 0 ? 'bg-firma-light' : 'bg-plus'}`} style={{ width: `${Math.max(2, Math.abs(v) / maxAbs * 100)}%` }} />
                  </span>
                  <span className="text-right"><b className={v < 0 ? 'text-firma-light' : ''}>{eur(v)}</b> <span className="text-ink-muted">/ {eur(b)}</span></span>
                </div>
              );
            })}
            <div className="text-[12px] text-ink-muted mt-1">Grüne Linie: mit Änderung. Grauer Balken: so wie geplant.</div>
          </div>
        </Card>
      )}
      {changes.length === 0 && <div className="text-[13px] text-ink-muted mx-1 leading-relaxed">Zum Beispiel: „Was, wenn das Auto 3.000 € kostet?“, „Was, wenn ElevenLabs ab März wegfällt?“ oder „Was, wenn wir den Kann-Ring halbieren?“. Gerechnet wird mit deinem echten Plan, nichts wird gespeichert.</div>}
    </div>
  );
};
