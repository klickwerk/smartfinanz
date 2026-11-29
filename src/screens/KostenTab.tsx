import { Fragment, useMemo, useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { COST_GROUPS, costList, costsCsv, sortCosts, type CostItem, type CostSort } from '../core/costs';
import { Card, Segmented } from '../ui/Glass';
import { IconChevronRight } from '../ui/icons';
import { euro } from '../ui/format';
import type { Transaction } from '../types';

const NEED_COLOR = { muss: '#9B87F5', kann: '#6EE7C8' } as const;
const amt = (i: CostItem) => `${i.estimated ? 'ca. ' : ''}${euro(i.amount)}`;
const shortDate = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: iso.slice(0, 4) !== String(new Date().getFullYear()) && iso.slice(0, 4) !== String(new Date().getFullYear() + 1) ? '2-digit' : undefined }) : '–');

const Row = ({ i, onOpen }: { i: CostItem; onOpen: (t: Transaction) => void }) => (
  <button type="button" onClick={() => onOpen(i.source)} className="w-full grid grid-cols-[10px_1fr_auto] desk:grid-cols-[10px_1fr_110px_190px_70px_90px] gap-x-3 items-center px-4 py-2.5 text-left border-t border-white/[.06] min-h-[52px]">
    <span className="w-2 h-2 rounded-full" style={{ background: NEED_COLOR[i.need] }} aria-label={i.need === 'muss' ? 'Muss' : 'Kann'} />
    <span className="min-w-0">
      <span className="block text-[15px] font-semibold truncate">{i.title}</span>
      <span className="block text-xs text-ink-muted desk:hidden truncate">{i.when} · nächste {shortDate(i.next)} · {euro(i.perYear)}/Jahr</span>
    </span>
    <span className="text-[15px] font-bold num text-right">{amt(i)}</span>
    <span className="hidden desk:block text-[13px] text-ink-muted truncate">{i.when}</span>
    <span className="hidden desk:block text-[13px] text-ink-muted num text-right">{shortDate(i.next)}</span>
    <span className="hidden desk:block text-[13px] num text-right">{euro(i.perYear)}</span>
  </button>
);

/** Forecast → Kosten: alle Kostenposten untereinander, jeder eine Zeile. Am Desktop zusätzlich das Jahresraster. */
export const KostenTab = ({ onEdit }: { onEdit: (t: Transaction) => void }) => {
  const f = useFinance();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<CostSort>('next');
  const [need, setNeed] = useState<'alle' | 'muss' | 'kann'>('alle');
  const [area, setArea] = useState<'alle' | 'privat' | 'firma'>('alle');
  const [person, setPerson] = useState('');
  const [view, setView] = useState<'liste' | 'raster'>('liste');
  const [closed, setClosed] = useState<string[]>([]);
  const firma = useMemo(() => new Set(f.people.people.filter((p) => p.kind === 'firma').map((p) => p.id)), [f.people.people]);
  const all = useMemo(() => costList(f.tx.allTransactions, new Date(), firma), [f.tx.allTransactions, firma]);
  const list = useMemo(() => sortCosts(all.filter((i) =>
    (need === 'alle' || i.need === need) && (area === 'alle' || i.area === area) && (!person || i.personId === person)
    && (!q.trim() || i.title.toLowerCase().includes(q.trim().toLowerCase()) || (i.source.category || '').toLowerCase().includes(q.trim().toLowerCase()))), sort),
  [all, need, area, person, q, sort]);
  const groups = COST_GROUPS.map((g) => ({ ...g, items: list.filter((i) => i.group === g.key) })).filter((g) => g.items.length);
  const total = list.reduce((s, i) => s + i.perYear, 0);
  const start = new Date(); start.setDate(1);
  const monthLabels = Array.from({ length: 12 }, (_, k) => new Date(start.getFullYear(), start.getMonth() + k, 1).toLocaleDateString('de-AT', { month: 'short' }));
  const monthSums = monthLabels.map((_, k) => list.reduce((s, i) => s + i.months[k], 0));
  const avg = monthSums.reduce((s, v) => s + v, 0) / 12;

  const exportCsv = () => {
    const blob = new Blob([`﻿${costsCsv(list)}`], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `kostenliste-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="flex flex-col gap-3">
      <Card className="p-4 flex flex-col gap-3">
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className="text-[16px] font-bold flex-1">{list.length} Kostenposten</span>
          <span className="text-[14px] text-ink-muted num">{euro(total)} in den nächsten 12 Monaten</span>
        </div>
        <input className="field" placeholder="Suchen, z. B. Versicherung" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="grid gap-2 tab:grid-cols-2">
          <Segmented label="Sortieren" value={sort} onChange={setSort} options={[{ value: 'next', label: 'Nächste' }, { value: 'amount', label: 'Betrag' }, { value: 'year', label: 'Pro Jahr' }]} />
          <Segmented label="Muss oder Kann" value={need} onChange={setNeed} options={[{ value: 'alle', label: 'Alle' }, { value: 'muss', label: 'Muss' }, { value: 'kann', label: 'Kann' }]} />
          <Segmented label="Bereich" value={area} onChange={setArea} options={[{ value: 'alle', label: 'Alles' }, { value: 'privat', label: 'Privat' }, { value: 'firma', label: 'Klickwerk' }]} />
          <select className="field" value={person} onChange={(e) => setPerson(e.target.value)} aria-label="Person">
            <option value="">Alle Personen</option>
            {f.people.people.filter((p) => p.kind !== 'firma').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
        <div className="flex gap-2 items-center">
          <div className="hidden tab:block w-[240px]"><Segmented label="Ansicht" value={view} onChange={setView} options={[{ value: 'liste', label: 'Liste' }, { value: 'raster', label: 'Jahresraster' }]} /></div>
          <button type="button" onClick={exportCsv} className="ml-auto text-link text-[14px] font-semibold min-h-[40px] px-1">Als CSV exportieren</button>
        </div>
      </Card>

      {(view === 'liste' || typeof window !== 'undefined' && window.innerWidth < 768) ? (
        <div className="flex flex-col gap-3">
          {groups.map((g) => {
            const open = !closed.includes(g.key) || !!q.trim();
            return (
              <Card key={g.key} className="overflow-hidden">
                <button type="button" onClick={() => setClosed(open ? [...closed, g.key] : closed.filter((k) => k !== g.key))} aria-expanded={open}
                  className="w-full flex items-center gap-2 px-4 py-3.5 text-left">
                  <span className="text-[17px]" aria-hidden>{g.emoji}</span>
                  <span className="text-[16px] font-bold flex-1">{g.label} <span className="text-ink-muted font-semibold text-[14px]">· {g.items.length}</span></span>
                  <span className="text-[14px] font-semibold num">{euro(g.items.reduce((s, i) => s + i.perYear, 0))}/Jahr</span>
                  <IconChevronRight className={`text-ink-faint transition-transform ${open ? 'rotate-90' : ''}`} />
                </button>
                {open && (
                  <>
                    <div className="hidden desk:grid grid-cols-[10px_1fr_110px_190px_70px_90px] gap-x-3 px-4 pb-1 text-[11px] font-bold text-ink-muted uppercase tracking-wide">
                      <span /><span>Posten</span><span className="text-right">Betrag</span><span>Wann</span><span className="text-right">Nächste</span><span className="text-right">Pro Jahr</span>
                    </div>
                    {g.items.map((i) => <Row key={i.id} i={i} onOpen={onEdit} />)}
                  </>
                )}
              </Card>
            );
          })}
          {groups.length === 0 && <Card className="p-4 text-sm text-ink-muted">Nichts gefunden.</Card>}
        </div>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-[13px] num border-collapse">
            <thead>
              <tr className="text-ink-muted text-[11px] uppercase tracking-wide">
                <th className="text-left font-bold px-3 py-2 sticky left-0 bg-[#141418] min-w-[180px]">Posten</th>
                {monthLabels.map((m, k) => <th key={k} className={`font-bold px-2 py-2 text-right ${monthSums[k] > avg * 1.25 ? 'text-firma-light' : ''}`}>{m}</th>)}
              </tr>
            </thead>
            <tbody>
              {groups.map((g) => (
                <Fragment key={g.key}>
                  <tr><td colSpan={13} className="px-3 pt-3 pb-1 text-[13px] font-bold text-ink-soft">{g.emoji} {g.label}</td></tr>
                  {g.items.map((i) => (
                    <tr key={i.id} className="border-t border-white/[.06] hover:bg-white/[.04] cursor-pointer" onClick={() => onEdit(i.source)}>
                      <td className="px-3 py-1.5 sticky left-0 bg-[#141418] truncate max-w-[220px]">{i.title}</td>
                      {i.months.map((v, k) => <td key={k} className="px-2 py-1.5 text-right">{v > 0 ? `${i.estimated ? '~' : ''}${Math.round(v).toLocaleString('de-AT')}` : ''}</td>)}
                    </tr>
                  ))}
                </Fragment>
              ))}
              <tr className="border-t-2 border-white/20 font-bold">
                <td className="px-3 py-2 sticky left-0 bg-[#141418]">Summe Monat</td>
                {monthSums.map((v, k) => <td key={k} className={`px-2 py-2 text-right ${v > avg * 1.25 ? 'text-firma-light' : ''}`}>{Math.round(v).toLocaleString('de-AT')}</td>)}
              </tr>
            </tbody>
          </table>
          <div className="px-3 py-2 text-[12px] text-ink-muted">Echte Beträge im Fälligkeitsmonat, in €. ~ = geschätzt. Gelb = teurer Monat (mehr als 25 % über dem Schnitt).</div>
        </Card>
      )}
      <div className="text-[12px] text-ink-muted mx-1"><span style={{ color: NEED_COLOR.muss }}>●</span> Muss · <span style={{ color: NEED_COLOR.kann }}>●</span> Kann. Antippen zum Bearbeiten. Ist ein Posten hier falsch, ist er überall falsch, darum hier korrigieren.</div>
    </div>
  );
};
