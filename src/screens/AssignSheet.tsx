import { useEffect, useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { assignBankTx } from '../app/bankClassify';
import { learnPattern } from '../core/bank';
import { Dot, FieldLabel, RING_COLOR, RING_LABEL, Segmented, Sheet, Toggle } from '../ui/Glass';
import { dayNum, euro, monthShort } from '../ui/format';
import type { Ring } from '../types';
import { CategoryPicker } from '../ui/CategoryPicker';
import { findCategory } from '../core/categories';

export const PROJECTS = ['Klickwerk allgemein', 'HypeRate', 'ElevenLabs Voices', 'Kundenprojekte'];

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
  const [incomeArea, setIncomeArea] = useState<'privat' | 'firma'>('privat');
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
    setIncomeArea(target.project || target.ring === 'firma' || findCategory(target.category)?.area === 'firma' ? 'firma' : 'privat');
    setLearn(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target?.id]);

  const area: 'privat' | 'firma' = kind === 'income' ? incomeArea : ring === 'firma' ? 'firma' : 'privat';
  const isFirma = (kind === 'expense' || kind === 'income') && area === 'firma';
  // Kategorie passt nicht mehr zu Ausgabe/Einnahme oder Privat/Firma → neu wählen
  useEffect(() => {
    const d = findCategory(category);
    if (d && (d.area !== area || d.group !== (kind === 'income' ? 'einnahme' : 'ausgabe'))) setCategory('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area, kind]);
  const valid = kind === 'budget' ? !!budgetId : kind === 'transfer' || category.trim().length > 0;

  const save = async () => {
    if (!target || !valid || saving) return;
    setSaving(true);
    const budget = budgets.find((b) => b.id === budgetId);
    await assignBankTx(target, {
      kind_of: kind,
      budget_id: kind === 'budget' ? budgetId || null : null,
      category: kind === 'budget' ? budget?.name || null : kind === 'transfer' ? 'Umbuchung' : category.trim() || null,
      ring: kind === 'budget' ? budget?.ring || null : kind === 'expense' ? ring : kind === 'income' && isFirma ? 'firma' : null,
      person_id: kind === 'budget' ? personId || budget?.personId || null : isFirma ? null : personId || null,
      project: isFirma ? project || 'Klickwerk allgemein' : null,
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
          {kind === 'expense' && (
            <div><FieldLabel>Welcher Ring?</FieldLabel>
              <Segmented label="Ring" value={ring} onChange={setRing}
                options={(['muss', 'kann', 'firma'] as Ring[]).map((r) => ({ value: r, label: <><Dot color={RING_COLOR[r]} />{RING_LABEL[r]}</> }))} /></div>
          )}
          {kind === 'income' && (
            <div><FieldLabel>Wohin gehört das Geld?</FieldLabel>
              <Segmented label="Bereich" value={incomeArea} onChange={setIncomeArea} options={[{ value: 'privat', label: 'Privat' }, { value: 'firma', label: 'Firma' }]} /></div>
          )}
          {(kind === 'expense' || kind === 'income') && (
            <div><FieldLabel>Kategorie</FieldLabel>
              <CategoryPicker value={category} onChange={setCategory} group={kind === 'income' ? 'einnahme' : 'ausgabe'} area={area} /></div>
          )}
          {isFirma && (
            <div><FieldLabel>Projekt</FieldLabel>
              <div className="flex flex-wrap gap-2">
                {PROJECTS.map((p) => (
                  <button key={p} type="button" onClick={() => setProject(p)} aria-pressed={(project || 'Klickwerk allgemein') === p}
                    className={`min-h-[40px] px-3.5 rounded-full text-[14px] font-semibold border ${(project || 'Klickwerk allgemein') === p ? 'bg-white/90 text-black border-white' : 'bg-white/[.06] border-white/[.12]'}`}>{p}</button>
                ))}
              </div></div>
          )}
          {(kind === 'expense' || kind === 'income' || kind === 'budget') && !isFirma && f.people.people.filter((p) => p.kind !== 'firma').length > 0 && (
            <label><FieldLabel>Für wen</FieldLabel>
              <select className="field" value={personId} onChange={(e) => setPersonId(e.target.value)}>
                <option value="">Ganzer Haushalt</option>
                {f.people.people.filter((p) => p.kind !== 'firma').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select></label>
          )}
          {kind === 'transfer' && <div className="text-[13px] text-ink-muted mx-1">Geld zwischen euren eigenen Konten. Zählt nicht als Ausgabe.</div>}
          <div className="flex items-center gap-3 mx-1">
            <span className="flex-1 text-[14px]">Künftige Umsätze von „{learnPattern(target)}“ genauso zuordnen{personId && !isFirma ? ` (auch für ${f.people.people.find((p) => p.id === personId)?.name})` : ''}</span>
            <Toggle label="Regel merken" checked={learn} onChange={setLearn} />
          </div>
        </>
      )}
    </Sheet>
  );
};
