import { useState } from 'react';
import { CategoryPicker } from '../ui/CategoryPicker';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../app/FinanceContext';
import { Card, Divider, Dot, FieldLabel, RING_COLOR, RING_LABEL, Segmented, Sheet, Toggle } from '../ui/Glass';
import { euro, parseEuro } from '../ui/format';
import type { CostKind, Ring, Transaction } from '../types';

type Recurrence = NonNullable<Transaction['recurrence']>;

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
  const [recurrence, setRecurrence] = useState<Recurrence>(source?.recurrence || 'none');
  const [date, setDate] = useState(source?.date || today);
  const [canWait, setCanWait] = useState(!!source?.flexibleUntil);
  const [waitUntil, setWaitUntil] = useState(source?.flexibleUntil || '');
  const [person, setPerson] = useState<string>(source?.familyId ? 'household' : source?.assignedTo || user?.id || '');
  const [personId, setPersonId] = useState<string>(source?.personId || '');
  const [saving, setSaving] = useState(false);

  const people = f.family.availableMembers.filter((m) => m.id !== 'overall');
  const value = parseEuro(amount);
  const valid = title.trim() && value > 0 && date;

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
      ring: type === 'income' ? null : ring,
      kind,
      necessity: type === 'expense' && ring === 'firma' ? necessity : null,
      flexibleUntil: canWait ? waitUntil || null : null,
      assignedTo: household ? user?.id : person || user?.id,
      familyId: household ? f.family.householdFamily?.id || null : null,
      createdBy: source?.createdBy || user?.id,
      personId: personId || null,
    };
    if (source) await f.tx.handleUpdateTransaction(source.id, payload);
    else await f.tx.handleAddTransaction(payload);
    setSaving(false);
    onClose();
  };

  const remove = async () => {
    if (!source) return;
    await f.tx.handleDeleteTransaction(source.id);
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

      <div><FieldLabel>Wie oft?</FieldLabel>
        <Segmented label="Wiederholung" value={recurrence} onChange={setRecurrence}
          options={[{ value: 'none', label: 'Einmal' }, { value: 'monthly', label: 'Monatlich' }, { value: 'quarterly', label: 'Quartal' }, { value: 'yearly', label: 'Jährlich' }]} /></div>

      <div><FieldLabel>Kategorie</FieldLabel>
        <CategoryPicker value={category} onChange={setCategory} group={type === 'income' ? 'einnahme' : 'ausgabe'} area={type === 'expense' && ring === 'firma' ? 'firma' : 'privat'} /></div>

      <Card className="overflow-hidden">
        <label className="flex items-center gap-3 px-4 py-2 text-[15px]">
          <span className="flex-1">Wann</span>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="!bg-transparent !border-0 !p-0 text-right text-ink-muted" />
        </label>
        {people.length > 0 && (
          <>
            <Divider />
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
            <option value="" className="bg-black">Haushalt allgemein</option>
            {f.people.people.map((p) => <option key={p.id} value={p.id} className="bg-black">{p.name}</option>)}
          </select>
        </label>
        <Divider />
        <div className="flex items-center gap-3 px-4 py-2 text-[15px] min-h-[52px]">
          <span className="flex-1">Betrag</span>
          <div className="w-[190px]"><Segmented label="fix oder schwankt" value={kind} onChange={setKind} options={[{ value: 'fix', label: 'fix' }, { value: 'schwankt', label: 'schwankt' }]} /></div>
        </div>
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

      {value > 0 && recurrence !== 'none' && (
        <div className="text-sm text-ink-muted text-center">
          {recurrence === 'monthly' ? `${euro(value * 12)} im Jahr` : recurrence === 'quarterly' ? `${euro(value * 4)} im Jahr` : 'einmal im Jahr'}
        </div>
      )}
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
