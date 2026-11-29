import { useEffect, useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { assignBankTx } from '../app/bankClassify';
import { learnPattern } from '../core/bank';
import { Dot, FieldLabel, RING_COLOR, RING_LABEL, Segmented, Sheet, Toggle } from '../ui/Glass';
import { dayNum, euro, monthShort } from '../ui/format';
import type { Ring } from '../types';

export type AssignKind = 'budget' | 'expense' | 'income' | 'transfer';

export interface AssignTarget {
  id: string;
  bookingDate: string;
  amount: number;
  counterparty: string | null;
  remittance: string | null;
  // aktuelle Zuordnung (beim Korrigieren)
  kind?: AssignKind | 'plan' | null;
  budgetId?: string | null;
  category?: string | null;
  ring?: Ring | null;
  personId?: string | null;
  project?: string | null;
}

/** Einen Bankumsatz zuordnen oder umhängen – mit optionaler Regel für künftige Umsätze. */
export const AssignSheet = ({ target, onClose, onSaved }: { target: AssignTarget | null; onClose: () => void; onSaved?: () => void }) => {
  const f = useFinance();
  const budgets = f.budgets.filter((b) => b.isActive);
  const [kind, setKind] = useState<AssignKind>('budget');
  const [budgetId, setBudgetId] = useState('');
  const [category, setCategory] = useState('');
  const [ring, setRing] = useState<Ring>('kann');
  const [personId, setPersonId] = useState('');
  const [learn, setLearn] = useState(true);
  const [project, setProject] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!target) return;
    const k = target.kind && target.kind !== 'plan' ? target.kind : target.amount > 0 ? 'income' : 'budget';
    setKind(k);
    setBudgetId(target.budgetId || budgets[0]?.id || '');
    setCategory(target.kind === 'budget' ? '' : target.category || '');
    setRing(target.ring || 'kann');
    setPersonId(target.personId || '');
    setProject(target.project || '');
    setLearn(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.id]);

  const valid = kind === 'budget' ? !!budgetId : kind === 'transfer' || category.trim().length > 0;

  const save = async () => {
    if (!target || !valid || saving) return;
    setSaving(true);
    const budget = budgets.find((b) => b.id === budgetId);
    await assignBankTx(target, {
      kind_of: kind,
      budget_id: kind === 'budget' ? budgetId || null : null,
      category: kind === 'budget' ? budget?.name || null : kind === 'transfer' ? 'Umbuchung' : category.trim() || null,
      ring: kind === 'budget' ? budget?.ring || null : kind === 'expense' ? ring : null,
      person_id: kind === 'budget' ? budget?.personId || null : personId || null,
      project: kind === 'expense' || kind === 'income' ? project.trim() || null : null,
    }, { learn, familyId: f.family.userFamilyId });
    await f.bank.reload();
    setSaving(false);
    onSaved?.();
    onClose();
  };

  return (
    <Sheet open={!!target} onClose={onClose} title="Zuordnen"
      actions={<button type="button" disabled={!valid || saving} onClick={save} className="text-link font-bold text-[16px] min-h-[44px] disabled:opacity-40">Sichern</button>}>
      {target && (
        <>
          <div className="text-center">
            <div className="text-[28px] font-extrabold num">{target.amount > 0 ? '+' : '−'}{euro(Math.abs(target.amount))}</div>
            <div className="text-[14px] text-ink-muted">{target.counterparty || target.remittance} · {dayNum(target.bookingDate)}. {monthShort(target.bookingDate)}</div>
            {target.counterparty && target.remittance && <div className="text-[12px] text-ink-faint mt-0.5">{target.remittance}</div>}
          </div>
          <Segmented label="Was ist das?" value={kind} onChange={setKind}
            options={[{ value: 'budget', label: 'Budget' }, { value: 'expense', label: 'Ausgabe' }, { value: 'income', label: 'Einnahme' }, { value: 'transfer', label: 'Umbuchung' }]} />
          {kind === 'budget' && (
            <label><FieldLabel>Welches Budget?</FieldLabel>
              <select className="field" value={budgetId} onChange={(e) => setBudgetId(e.target.value)}>
                {budgets.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select></label>
          )}
          {(kind === 'expense' || kind === 'income') && (
            <>
              <label><FieldLabel>Kategorie</FieldLabel>
                <input className="field" value={category} placeholder={kind === 'income' ? 'z. B. Umsatz Klickwerk' : 'z. B. Haus & Garten'} onChange={(e) => setCategory(e.target.value)} /></label>
              {kind === 'expense' && (
                <div><FieldLabel>Welcher Ring?</FieldLabel>
                  <Segmented label="Ring" value={ring} onChange={setRing}
                    options={(['muss', 'kann', 'firma'] as Ring[]).map((r) => ({ value: r, label: <><Dot color={RING_COLOR[r]} />{RING_LABEL[r]}</> }))} /></div>
              )}
              {f.people.people.length > 0 && (
                <label><FieldLabel>Für wen / Bereich</FieldLabel>
                  <select className="field" value={personId} onChange={(e) => setPersonId(e.target.value)}>
                    <option value="">Haushalt allgemein</option>
                    {f.people.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select></label>
              )}
            </>
          )}
          {(kind === 'expense' || kind === 'income') && (
            <label><FieldLabel>Firmenprojekt (falls Firma)</FieldLabel>
              <input className="field" list="sf-projects" value={project} placeholder="z. B. HypeRate" onChange={(e) => setProject(e.target.value)} />
              <datalist id="sf-projects">{['HypeRate', 'ElevenLabs Voices', 'Kundenprojekte', 'Klickwerk allgemein'].map((p) => <option key={p} value={p} />)}</datalist></label>
          )}
          {kind === 'transfer' && <div className="text-[13px] text-ink-muted mx-1">Geld zwischen euren eigenen Konten. Zählt nicht als Ausgabe.</div>}
          <div className="flex items-center gap-3 mx-1">
            <span className="flex-1 text-[14px]">Künftige Umsätze von „{learnPattern(target)}“ genauso zuordnen</span>
            <Toggle label="Regel merken" checked={learn} onChange={setLearn} />
          </div>
        </>
      )}
    </Sheet>
  );
};
