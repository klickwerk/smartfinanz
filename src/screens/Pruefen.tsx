import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { loadMonth, loadProgress, saveHistoryEdit, setReviewed } from '../app/review';
import { confidence, reviewOrder, type MonthProgress, type ReviewItem } from '../core/review';
import { Card, FieldLabel, ScreenTitle, Segmented, Sheet, Toggle } from '../ui/Glass';
import { IconCheck } from '../ui/icons';
import { dayNum, euro, monthShort } from '../ui/format';
import { AssignSheet, type AssignTarget } from './AssignSheet';

const monthName = (key: string) => new Date(`${key}-01T00:00:00`).toLocaleDateString('de-AT', { month: 'long', year: 'numeric' });
const CATEGORIES_HINT = ['Lebensmittel & Drogerie', 'Haus: Anschaffungen & Renovierung', 'Mobilität', 'Freizeit & Unternehmungen', 'Kinder & Games', 'Abos privat', 'Gesundheit', 'Versicherungen', 'Schulden & Raten', 'An Alex', 'Tristan', 'Firma: Software, Geräte & Internet', 'Firma: SVS', 'Kunden & Plattformen', 'Sonstiges'];

const Chip = ({ children, tone }: { children: React.ReactNode; tone?: 'warn' | 'firma' }) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[12px] font-semibold ${tone === 'warn' ? 'bg-[rgba(246,207,122,.18)] text-firma-light' : tone === 'firma' ? 'bg-[rgba(246,207,122,.12)] text-[#F6CF7A]' : 'bg-white/[.10] text-ink-soft'}`}>{children}</span>
);

/** Bearbeiten einer importierten Buchung (Verlauf). */
const HistorySheet = ({ item, onClose, onSaved }: { item: ReviewItem | null; onClose: () => void; onSaved: (others: number) => void }) => {
  const f = useFinance();
  const [group, setGroup] = useState<ReviewItem['group']>('ausgabe');
  const [category, setCategory] = useState('');
  const [area, setArea] = useState<'privat' | 'firma'>('privat');
  const [project, setProject] = useState('');
  const [learn, setLearn] = useState(true);
  useEffect(() => {
    if (!item) return;
    setGroup(item.group); setCategory(item.category || ''); setArea(item.area); setProject(item.project || ''); setLearn(true);
  }, [item]);
  if (!item) return null;
  const save = async () => {
    const others = await saveHistoryEdit(item, { group, category, area, project: project.trim() || null }, learn, f.family.userFamilyId);
    onSaved(others);
    onClose();
  };
  return (
    <Sheet open={!!item} onClose={onClose} title="Zuordnen"
      actions={<button type="button" onClick={save} disabled={group !== 'transfer' && !category.trim()} className="text-link font-bold text-[16px] min-h-[44px] disabled:opacity-40">Sichern</button>}>
      <div className="text-center">
        <div className="text-[28px] font-extrabold num">{item.amount > 0 ? '+' : '−'}{euro(Math.abs(item.amount))}</div>
        <div className="text-[14px] text-ink-muted">{item.counterparty || '–'} · {dayNum(item.date)}. {monthShort(item.date)} {item.date.slice(0, 4)} · {item.account}</div>
        {item.remittance && <div className="text-[12px] text-ink-faint mt-0.5">{item.remittance}</div>}
      </div>
      <Segmented label="Art" value={group} onChange={setGroup} options={[{ value: 'ausgabe', label: 'Ausgabe' }, { value: 'einnahme', label: 'Einnahme' }, { value: 'transfer', label: 'Umbuchung' }]} />
      {group !== 'transfer' && (
        <>
          <label><FieldLabel>Kategorie</FieldLabel>
            <input className="field" list="pruef-cats" value={category} onChange={(e) => setCategory(e.target.value)} />
            <datalist id="pruef-cats">{CATEGORIES_HINT.map((c) => <option key={c} value={c} />)}</datalist></label>
          <div><FieldLabel>Bereich</FieldLabel>
            <Segmented label="Bereich" value={area} onChange={setArea} options={[{ value: 'privat', label: 'Privat' }, { value: 'firma', label: 'Firma' }]} /></div>
          {area === 'firma' && (
            <label><FieldLabel>Projekt</FieldLabel>
              <input className="field" list="pruef-projects" value={project} placeholder="z. B. HypeRate" onChange={(e) => setProject(e.target.value)} />
              <datalist id="pruef-projects">{['HypeRate', 'ElevenLabs Voices', 'Kundenprojekte', 'Klickwerk allgemein'].map((p) => <option key={p} value={p} />)}</datalist></label>
          )}
        </>
      )}
      <div className="flex items-center gap-3 mx-1">
        <span className="flex-1 text-[14px]">Künftig immer so für „{item.counterparty}“ (auch alle noch ungeprüften)</span>
        <Toggle label="Künftig immer so" checked={learn} onChange={setLearn} />
      </div>
    </Sheet>
  );
};

/** Prüfen: Inbox Zero für Buchungen – Monat für Monat, unsichere zuerst, eine Entscheidung pro Zeile. */
export const Pruefen = () => {
  const f = useFinance();
  const [progress, setProgress] = useState<MonthProgress[] | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [items, setItems] = useState<ReviewItem[] | null>(null);
  const [onlyOpen, setOnlyOpen] = useState<'offen' | 'alle'>('offen');
  const [focus, setFocus] = useState(0);
  const [bankTarget, setBankTarget] = useState<{ item: ReviewItem; t: AssignTarget } | null>(null);
  const [histTarget, setHistTarget] = useState<ReviewItem | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const touch = useRef<{ x: number; id: string } | null>(null);

  const refreshProgress = useCallback(() => loadProgress().then((p) => {
    setProgress(p);
    setMonth((m) => m || p.find((x) => x.reviewed < x.total)?.key || p[0]?.key || null);
  }), []);
  useEffect(() => { refreshProgress(); }, [refreshProgress]);
  useEffect(() => { if (month) { setItems(null); setFocus(0); loadMonth(month).then(setItems); } }, [month]);

  const people = useMemo(() => new Map(f.people.people.map((p) => [p.id, p.name])), [f.people.people]);
  const budgets = useMemo(() => new Map(f.budgets.map((b) => [b.id, b.name])), [f.budgets]);
  const list = useMemo(() => (items ? reviewOrder(items).filter((i) => onlyOpen === 'alle' || !i.reviewedAt) : []), [items, onlyOpen]);
  const cur = progress?.find((p) => p.key === month);
  const total = progress?.reduce((s, p) => ({ t: s.t + p.total, r: s.r + p.reviewed }), { t: 0, r: 0 });

  const markLocal = (ids: string[], reviewed: boolean) => {
    const at = reviewed ? new Date().toISOString() : null;
    setItems((xs) => xs && xs.map((x) => (ids.includes(x.id) ? { ...x, reviewedAt: at } : x)));
    setProgress((ps) => ps && ps.map((p) => (p.key === month ? { ...p, reviewed: Math.max(0, p.reviewed + (reviewed ? ids.length : -ids.length)) } : p)));
  };
  const passt = async (i: ReviewItem) => {
    if (i.reviewedAt) return;
    markLocal([i.id], true);
    await setReviewed([i]);
  };
  const edit = (i: ReviewItem) => {
    if (i.source === 'history') { setHistTarget(i); return; }
    setBankTarget({
      item: i,
      t: { id: i.id, bookingDate: i.date, amount: i.amount, counterparty: i.counterparty, remittance: i.remittance,
        kind: i.group === 'transfer' ? 'transfer' : i.budgetId ? 'budget' : i.group === 'einnahme' ? 'income' : 'expense',
        budgetId: i.budgetId, category: i.category, ring: i.ring, personId: i.personId, project: i.project },
    });
  };
  const restPasst = async () => {
    const rest = (items || []).filter((i) => !i.reviewedAt && confidence(i) !== 'unsicher');
    if (!rest.length) return;
    markLocal(rest.map((i) => i.id), true);
    await setReviewed(rest);
    setNote(`${rest.length} Buchungen als geprüft markiert. Unsichere bleiben stehen.`);
  };

  // Tastatur: J/K weiter/zurück, E passt, R/P/B/W ändern
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (bankTarget || histTarget || (e.target as HTMLElement)?.closest('input, textarea, select')) return;
      const k = e.key.toLowerCase();
      if (k === 'j') { setFocus((x) => Math.min(list.length - 1, x + 1)); e.preventDefault(); }
      else if (k === 'k') { setFocus((x) => Math.max(0, x - 1)); e.preventDefault(); }
      else if (k === 'e' && list[focus]) { passt(list[focus]); e.preventDefault(); }
      else if (['r', 'p', 'b', 'w'].includes(k) && list[focus]) { edit(list[focus]); e.preventDefault(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, focus, bankTarget, histTarget]);
  useEffect(() => { document.getElementById(`pruef-${list[focus]?.id}`)?.scrollIntoView({ block: 'nearest' }); }, [focus, list]);

  return (
    <div className="flex flex-col gap-3">
      <ScreenTitle eyebrow={total ? `${f.householdName} · ${total.r.toLocaleString('de-AT')} von ${total.t.toLocaleString('de-AT')} Buchungen geprüft` : f.householdName} title="Prüfen" />

      <div className="flex gap-2 overflow-x-auto -mx-1 px-1 pb-1" role="radiogroup" aria-label="Monat">
        {(progress || []).map((p) => {
          const done = p.reviewed >= p.total;
          return (
            <button key={p.key} type="button" role="radio" aria-checked={p.key === month} onClick={() => setMonth(p.key)}
              className={`min-h-[44px] px-3.5 rounded-2xl text-left flex-shrink-0 ${p.key === month ? 'bg-white/90 text-black' : 'glass text-ink'}`}>
              <div className="text-[13px] font-bold whitespace-nowrap">{new Date(`${p.key}-01T00:00:00`).toLocaleDateString('de-AT', { month: 'short', year: '2-digit' })}</div>
              <div className={`text-[12px] num ${p.key === month ? 'text-black/60' : done ? 'text-plus' : 'text-ink-muted'}`}>{done ? '✓ geprüft' : `${p.total - p.reviewed} offen`}</div>
            </button>
          );
        })}
        {!progress && <div className="h-[44px] w-full skeleton rounded-2xl" />}
      </div>

      {month && cur && (
        <Card className="p-4 flex flex-col gap-2.5">
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-[17px] font-bold flex-1">{monthName(month)}</span>
            <span className="text-[14px] text-ink-muted num">{cur.reviewed} von {cur.total} geprüft</span>
          </div>
          <div className="h-[7px] rounded-full bg-white/[.10] overflow-hidden" role="progressbar" aria-valuenow={Math.round((cur.reviewed / Math.max(1, cur.total)) * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Fortschritt">
            <div className="h-full rounded-full bg-plus/80" style={{ width: `${(cur.reviewed / Math.max(1, cur.total)) * 100}%` }} />
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <div className="w-[200px]"><Segmented label="Anzeige" value={onlyOpen} onChange={setOnlyOpen} options={[{ value: 'offen', label: 'Offen' }, { value: 'alle', label: 'Alle' }]} /></div>
            {cur.reviewed < cur.total && <button type="button" onClick={restPasst} className="glass rounded-2xl min-h-[40px] px-3.5 text-[14px] font-semibold">Rest des Monats passt</button>}
          </div>
          {note && <div className="text-[13px] text-plus">{note}</div>}
          <div className="text-[13px] text-ink-muted hidden desk:block">Tastatur: <b>E</b> passt · <b>J</b>/<b>K</b> nächste/vorige · <b>R</b> <b>P</b> <b>B</b> <b>W</b> ändern</div>
          <div className="text-[13px] text-ink-muted desk:hidden">Nach rechts wischen = passt, nach links oder tippen = ändern.</div>
        </Card>
      )}

      {items === null && month && <div className="h-[200px] skeleton rounded-[22px]" />}
      {items && list.length === 0 && (
        <Card className="p-5 text-center flex flex-col gap-1">
          <div className="text-[17px] font-bold">Alles geprüft</div>
          <div className="text-[14px] text-ink-muted">{monthName(month!)} passt. Weiter mit dem nächsten offenen Monat oben.</div>
        </Card>
      )}

      {list.length > 0 && (
        <Card className="overflow-hidden">
          {list.map((i, idx) => {
            const c = confidence(i);
            return (
              <div key={i.id} id={`pruef-${i.id}`}
                onTouchStart={(e) => { touch.current = { x: e.touches[0].clientX, id: i.id }; }}
                onTouchEnd={(e) => {
                  const t = touch.current; touch.current = null;
                  if (!t || t.id !== i.id) return;
                  const dx = e.changedTouches[0].clientX - t.x;
                  if (dx > 70) passt(i); else if (dx < -70) edit(i);
                }}
                className={`flex items-center gap-3 px-4 py-2.5 border-t border-white/[.08] first:border-t-0 ${idx === focus ? 'bg-white/[.06]' : ''} ${i.reviewedAt ? 'opacity-55' : ''}`}>
                <div className="w-[34px] text-center flex-shrink-0">
                  <div className="text-[16px] font-bold num">{dayNum(i.date)}</div>
                  <div className="text-xs font-bold text-ink-muted">{monthShort(i.date)}</div>
                </div>
                <button type="button" onClick={() => { setFocus(idx); edit(i); }} className="flex-1 min-w-0 text-left min-h-[44px]">
                  <div className="text-[15px] font-semibold truncate">{i.counterparty || i.remittance || 'Buchung'}</div>
                  <div className="flex flex-wrap gap-1 mt-0.5">
                    {c === 'unsicher' && !i.reviewedAt && <Chip tone="warn">unsicher</Chip>}
                    <Chip>{i.group === 'transfer' ? 'Umbuchung' : i.category || 'ohne Kategorie'}</Chip>
                    {i.group !== 'transfer' && <Chip tone={i.area === 'firma' ? 'firma' : undefined}>{i.area === 'firma' ? 'Firma' : 'Privat'}</Chip>}
                    {i.project && <Chip>{i.project}</Chip>}
                    {i.budgetId && budgets.get(i.budgetId) && <Chip>Budget: {budgets.get(i.budgetId)}</Chip>}
                    {i.personId && people.get(i.personId) && <Chip>{people.get(i.personId)}</Chip>}
                  </div>
                </button>
                <span className={`text-[15px] font-semibold num ${i.amount > 0 ? 'text-plus' : ''}`}>{i.amount > 0 ? '+' : '−'}{euro(Math.abs(i.amount))}</span>
                <button type="button" onClick={() => (i.reviewedAt ? (markLocal([i.id], false), setReviewed([i], false)) : passt(i))}
                  aria-label={i.reviewedAt ? 'wieder öffnen' : 'passt'}
                  className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 border ${i.reviewedAt ? 'bg-plus/90 border-plus text-black' : 'border-white/25 text-ink-faint hover:text-white'}`}>
                  <IconCheck size={16} />
                </button>
              </div>
            );
          })}
        </Card>
      )}

      <AssignSheet target={bankTarget?.t ?? null} onClose={() => setBankTarget(null)}
        onSaved={async () => {
          if (!bankTarget) return;
          await setReviewed([bankTarget.item]);
          setItems(await loadMonth(month!));
          refreshProgress();
        }} />
      <HistorySheet item={histTarget} onClose={() => setHistTarget(null)}
        onSaved={async (others) => {
          setItems(await loadMonth(month!));
          refreshProgress();
          setNote(others > 0 ? `Gespeichert. ${others} weitere ungeprüfte Buchungen von diesem Empfänger gleich mit angepasst.` : 'Gespeichert.');
        }} />
    </div>
  );
};
