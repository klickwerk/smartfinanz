import { useState } from 'react';
import { CategoryPicker } from '../ui/CategoryPicker';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../app/FinanceContext';
import { Card, Divider, Dot, FieldLabel, RING_COLOR, RING_LABEL, Segmented, Sheet, Toggle } from '../ui/Glass';
import { euro, parseEuro } from '../ui/format';
import { occurrenceDates, timesPerYear } from '../core/recurrence';
import { showToast } from '../ui/toast';
import type { CostKind, Ring, Transaction } from '../types';

type Recurrence = NonNullable<Transaction['recurrence']>;
type Rhythm = 'none' | 'weekly' | 'monthly' | 'every' | 'quarterly' | 'yearly' | 'custom';
const RHYTHMS: { value: Rhythm; label: string }[] = [
  { value: 'none', label: 'Einmalig' }, { value: 'weekly', label: 'Wöchentlich' }, { value: 'monthly', label: 'Monatlich' },
  { value: 'every', label: 'Alle X Monate' }, { value: 'quarterly', label: 'Vierteljährlich' }, { value: 'yearly', label: 'Jährlich' },
  { value: 'custom', label: 'In bestimmten Monaten' },
];
const MON = ['Jän', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

/** Neu erfassen / bearbeiten. Bei generierten Wiederholungen wird die Ursprungsbuchung bearbeitet. */
export const Erfassen = ({ open, editing, onClose }: { open: boolean; editing: Transaction | null; onClose: () => void }) => {
  if (!open) return null;
  return <ErfassenForm editing={editing} onClose={onClose} />;
};

const ErfassenForm = ({ editing, onClose }: { editing: Transaction | null; onClose: () => void }) => {
  const f = useFinance();
  const { user } = useAuth();
  const source = editing?.generatedFrom ? f.tx.allTransactions.find((t) => t.id === editing.generatedFrom) || editing : editing;
  const today = new Date().toISOString().slice(0, 10);

  const [type, setType] = useState<'expense' | 'income'>(source?.type === 'income' ? 'income' : 'expense');
  const [amount, setAmount] = useState(source ? String(Math.abs(source.amount)).replace('.', ',') : '');
  const [title, setTitle] = useState(source?.title || '');
  const [category, setCategory] = useState(source?.category || '');
  const [ring, setRing] = useState<Ring>(source?.ring || 'muss');
  const [kind, setKind] = useState<CostKind>(source?.kind || 'fix');
  const [necessity, setNecessity] = useState<'muss' | 'kann'>(source?.necessity === 'kann' ? 'kann' : 'muss');
  const [rhythm, setRhythm] = useState<Rhythm>(source?.recurrence === 'monthly' && (source.recurrenceInterval || 1) > 1 ? 'every' : (source?.recurrence as Rhythm) || 'none');
  const [interval, setEvery] = useState(String(source?.recurrenceInterval && source.recurrenceInterval > 1 ? source.recurrenceInterval : 2));
  const [months, setMonths] = useState<number[]>(source?.months || []);
  const [endDate, setEndDate] = useState(source?.endDate || '');
  const [certainty, setCertainty] = useState<'sicher' | 'wahrscheinlich' | 'upside'>(source?.certainty || 'sicher');
  const recurrence: Recurrence = rhythm === 'every' ? 'monthly' : rhythm;
  const [date, setDate] = useState(source?.date || today);
  const [canWait, setCanWait] = useState(!!source?.flexibleUntil);
  const [waitUntil, setWaitUntil] = useState(source?.flexibleUntil || '');
  const [person, setPerson] = useState<string>(source?.familyId ? 'household' : source?.assignedTo || user?.id || '');
  const [personId, setPersonId] = useState<string>(source?.personId || '');
  const [saving, setSaving] = useState(false);

  const people = f.family.availableMembers.filter((m) => m.id !== 'overall');
  const value = parseEuro(amount);
  const valid = title.trim() && value > 0 && date && (rhythm !== 'custom' || months.length > 0);
  const preview = valid ? occurrenceDates({ date, recurrence, recurrenceInterval: rhythm === 'every' ? Number(interval) || 2 : null, months, endDate: endDate || null },
    new Date(new Date(date).getFullYear() + 3, 0, 1), 50).filter((d) => d >= new Date(new Date().toDateString())).slice(0, 4) : [];
  const perYear = value > 0 ? value * timesPerYear({ recurrence, recurrenceInterval: rhythm === 'every' ? Number(interval) || 2 : null, months }) : 0;

  const save = async () => {
    if (!valid || saving) return;
    setSaving(true);
    const household = person === 'household' || person === f.family.householdFamily?.id;
    const payload: Omit<Transaction, 'id'> = {
      title: title.trim(),
      amount: value,
      type,
      category: (category || title).trim(),
      date,
      currency: 'EUR',
      status: source?.status === 'completed' ? 'completed' : 'pending',
      description: source?.description,
      tags: source?.tags || [],
      recurrence,
      recurrenceInterval: rhythm === 'every' ? Math.max(2, Number(interval) || 2) : null,
      months: rhythm === 'custom' ? [...months].sort((a, b) => a - b) : null,
      endDate: endDate || null,
      certainty: type === 'income' ? certainty : null,
      ring: type === 'income' ? null : ring,
      kind,
      necessity: type === 'expense' && ring === 'firma' ? necessity : null,
      flexibleUntil: canWait ? waitUntil || null : null,
      assignedTo: household ? user?.id : person || user?.id,
      familyId: household ? f.family.householdFamily?.id || null : null,
      createdBy: source?.createdBy || user?.id,
      personId: personId || null,
    };
    if (source) {
      const { id, ...before } = source;
      await f.tx.handleUpdateTransaction(source.id, payload);
      showToast('Gespeichert', { label: 'Rückgängig', run: () => { f.tx.handleUpdateTransaction(id, before); } });
    } else {
      await f.tx.handleAddTransaction(payload);
      showToast('Angelegt');
    }
    setSaving(false);
    onClose();
  };

  const remove = async () => {
    if (!source) return;
    const { id: _id, ...before } = source;
    await f.tx.handleDeleteTransaction(source.id);
    showToast('Gelöscht', { label: 'Rückgängig', run: () => { f.tx.handleAddTransaction(before); } });
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={source ? 'Bearbeiten' : 'Neu'}
      actions={<button type="button" disabled={!valid || saving} onClick={save} className="text-link font-bold text-[16px] min-h-[44px] disabled:opacity-40">Sichern</button>}>
      <Segmented label="Art" value={type} onChange={setType} options={[{ value: 'expense', label: 'Ausgabe' }, { value: 'income', label: 'Einnahme' }]} />

      <div className="text-center">
        <label className="block">
          <span className="sr-only">Betrag in Euro</span>
          <div className="flex items-baseline justify-center gap-1">
            <input inputMode="decimal" autoFocus={!source} value={amount} placeholder="0" onChange={(e) => setAmount(e.target.value.replace(/[^0-9,.]/g, ''))}
              style={{ width: `${Math.max(1, amount.length) * 0.62 + 0.2}em` }}
              className="bg-transparent border-0 outline-none text-center text-[64px] font-extrabold tracking-[-.05em] leading-none max-w-[280px] text-white placeholder:text-white/30 num" />
            <span className="text-[40px] font-extrabold text-ink-muted">€</span>
          </div>
        </label>
        <label className="block mt-2">
          <span className="sr-only">Wofür?</span>
          <input value={title} placeholder="Wofür?" onChange={(e) => setTitle(e.target.value)}
            className="w-full text-center border-0 bg-transparent outline-none text-[18px] font-semibold text-ink placeholder:text-ink-faint" />
        </label>
      </div>

      {type === 'expense' && (
        <div><FieldLabel>Welcher Ring?</FieldLabel>
          <Segmented label="Ring" value={ring} onChange={setRing}
            options={(['muss', 'kann', 'firma'] as Ring[]).map((r) => ({ value: r, label: <><Dot color={RING_COLOR[r]} />{RING_LABEL[r]}</> }))} /></div>
      )}
      {type === 'expense' && ring === 'firma' && (
        <div><FieldLabel>Für die Firma unverzichtbar?</FieldLabel>
          <Segmented label="Muss oder Kann" value={necessity} onChange={setNecessity}
            options={[{ value: 'muss', label: 'Muss (z. B. Server)' }, { value: 'kann', label: 'Kann (z. B. Tool)' }]} /></div>
      )}

      <div className="flex flex-col gap-2">
        <FieldLabel>Wann?</FieldLabel>
        <select className="field" value={rhythm} onChange={(e) => setRhythm(e.target.value as Rhythm)} aria-label="Rhythmus">
          {RHYTHMS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        {rhythm === 'every' && (
          <label className="flex items-center gap-2 text-[15px] mx-1">alle
            <input className="field num !w-[80px] text-center" inputMode="numeric" value={interval} onChange={(e) => setEvery(e.target.value.replace(/\D/g, ''))} /> Monate</label>
        )}
        {rhythm === 'custom' && (
          <div className="grid grid-cols-6 gap-1.5" role="group" aria-label="Monate">
            {MON.map((m, i) => {
              const on = months.includes(i + 1);
              return (
                <button key={m} type="button" aria-pressed={on} onClick={() => setMonths(on ? months.filter((x) => x !== i + 1) : [...months, i + 1])}
                  className={`min-h-[40px] rounded-xl text-[14px] font-semibold border ${on ? 'bg-white/90 text-black border-white' : 'bg-white/[.06] border-white/[.12]'}`}>{m}</button>
              );
            })}
          </div>
        )}
        <div className="grid grid-cols-2 gap-2">
          <label><span className="text-xs text-ink-muted mx-1">{rhythm === 'none' ? 'Am' : 'Erster Termin'}</span>
            <input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} /></label>
          {rhythm !== 'none' && (
            <label><span className="text-xs text-ink-muted mx-1">Bis (optional)</span>
              <input type="date" className="field" value={endDate} onChange={(e) => setEndDate(e.target.value)} /></label>
          )}
        </div>
        <div className="flex items-center gap-3 mx-1 min-h-[44px]">
          <span className="flex-1 text-[15px]">Betrag geschätzt („ca.“)</span>
          <Toggle checked={kind === 'schwankt'} onChange={(v) => setKind(v ? 'schwankt' : 'fix')} label="Betrag geschätzt" />
        </div>
        {preview.length > 0 && (
          <div className="text-[13px] text-ink-muted mx-1 num">
            Nächste Termine: {preview.map((d) => d.toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit' })).join(' · ')}
            {rhythm !== 'none' && perYear > 0 && <> — {kind === 'schwankt' ? 'ca. ' : ''}{euro(perYear)} im Jahr</>}
          </div>
        )}
      </div>

      {type === 'income' && (
        <div><FieldLabel>Wie sicher kommt das Geld?</FieldLabel>
          <Segmented label="Sicherheit" value={certainty} onChange={setCertainty}
            options={[{ value: 'sicher', label: 'Sicher' }, { value: 'wahrscheinlich', label: 'Wahrscheinlich' }, { value: 'upside', label: 'Upside' }]} /></div>
      )}

      <div><FieldLabel>Kategorie</FieldLabel>
        <CategoryPicker value={category} onChange={setCategory} group={type === 'income' ? 'einnahme' : 'ausgabe'} area={type === 'expense' && ring === 'firma' ? 'firma' : 'privat'} /></div>

      <Card className="overflow-hidden">
        {people.length > 0 && (
          <>
            <label className="flex items-center gap-3 px-4 py-2 text-[15px]">
              <span className="flex-1">Sichtbar für</span>
              <select value={person} onChange={(e) => setPerson(e.target.value)} className="bg-transparent border-0 outline-none text-right text-firma-light font-semibold min-h-[40px]">
                {people.map((m) => <option key={m.id} value={m.id === f.family.householdFamily?.id ? 'household' : m.id} className="bg-black">{m.name}</option>)}
              </select>
            </label>
          </>
        )}
        <Divider />
        <label className="flex items-center gap-3 px-4 py-2 text-[15px]">
          <span className="flex-1">Für wen / Bereich</span>
          <select value={personId} onChange={(e) => setPersonId(e.target.value)} className="bg-transparent border-0 outline-none text-right text-firma-light font-semibold min-h-[40px]">
            <option value="" className="bg-black">Ganzer Haushalt</option>
            {f.people.people.map((p) => <option key={p.id} value={p.id} className="bg-black">{p.name}</option>)}
          </select>
        </label>
        {type === 'expense' && (
          <>
            <Divider />
            <div className="flex items-center gap-3 px-4 py-2 text-[15px] min-h-[52px]">
              <span className="flex-1">Kann warten</span>
              <Toggle checked={canWait} onChange={setCanWait} label="Kann warten" />
            </div>
            {canWait && (
              <label className="flex items-center gap-3 px-4 pb-3 text-[15px]">
                <span className="flex-1 text-ink-muted">bis</span>
                <input type="date" value={waitUntil} onChange={(e) => setWaitUntil(e.target.value)} className="!bg-transparent !border-0 !p-0 text-right" />
              </label>
            )}
          </>
        )}
      </Card>

      {source ? (
        <button type="button" onClick={remove} className="min-h-[44px] text-[#FF6961] font-semibold">
          {source.recurrence && source.recurrence !== 'none' ? 'Ganze Serie löschen' : 'Löschen'}
        </button>
      ) : (
        <div className="text-[13px] text-ink-muted text-center">Beleg? Einfach ein Foto an Claude schicken.</div>
      )}
    </Sheet>
  );
};
