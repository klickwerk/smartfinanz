import { useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { MemberChips } from '../app/Shell';
import { monthKey, ringSummary } from '../core/forecast';
import { Card, Dot, FieldLabel, RING_COLOR, RING_LABEL, ScreenTitle, Segmented, Sheet, Row } from '../ui/Glass';
import { RingStack } from '../ui/RingStack';
import { BudgetOverview } from './BudgetOverview';
import { BudgetDetail } from './BudgetDetail';
import { euro, monthLong, parseEuro } from '../ui/format';
import type { Budget, CostKind, Ring } from '../types';

const emptyBudget = { name: '', ring: 'muss' as Ring, kind: 'schwankt' as CostKind, amount: '', spent: '', personId: '' };

/** Budget anlegen oder ändern: monatlicher Topf in einem Ring, z. B. "Essen & Haushalt". */
export const BudgetSheet = ({ budget, onClose }: { budget: Budget | 'new' | null; onClose: () => void }) => {
  const f = useFinance();
  const editing = budget && budget !== 'new' ? budget : null;
  const [form, setForm] = useState(() =>
    editing
      ? { name: editing.name, ring: editing.ring || 'muss', kind: editing.kind || 'schwankt', amount: String(editing.budgetedAmount), spent: String(editing.spentAmount || 0), personId: editing.personId || '' }
      : emptyBudget,
  );
  const amount = parseEuro(form.amount);
  const valid = form.name.trim() && amount > 0;

  const save = async () => {
    if (!valid) return;
    const now = new Date();
    const payload: Omit<Budget, 'id'> = {
      name: form.name.trim(),
      category: form.name.trim(),
      budgetedAmount: amount,
      spentAmount: Math.max(0, parseEuro(form.spent) || 0),
      startDate: editing?.startDate || new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10),
      endDate: editing?.endDate || new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10),
      recurrence: 'monthly',
      color: RING_COLOR[form.ring],
      isActive: true,
      ring: form.ring,
      kind: form.kind,
      familyId: editing?.familyId ?? f.family.userFamilyId,
      personId: form.personId || null,
    };
    if (editing) await f.handleEditBudget(editing.id, payload);
    else await f.handleAddBudget(payload);
    onClose();
  };

  return (
    <Sheet open={!!budget} onClose={onClose} title={editing ? 'Budget' : 'Neues Budget'}
      actions={<button type="button" disabled={!valid} onClick={save} className="text-link font-bold text-[16px] min-h-[44px] disabled:opacity-40">Sichern</button>}>
      <label><FieldLabel>Wofür?</FieldLabel>
        <input className="field" value={form.name} placeholder="z. B. Essen & Haushalt" onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <div><FieldLabel>Welcher Ring?</FieldLabel>
        <Segmented label="Ring" value={form.ring} onChange={(ring) => setForm({ ...form, ring })}
          options={(['muss', 'kann', 'firma'] as Ring[]).map((r) => ({ value: r, label: <><Dot color={RING_COLOR[r]} />{RING_LABEL[r]}</> }))} /></div>
      <div><FieldLabel>Betrag</FieldLabel>
        <Segmented label="Art" value={form.kind} onChange={(kind) => setForm({ ...form, kind })}
          options={[{ value: 'fix', label: 'fix' }, { value: 'schwankt', label: 'schwankt' }]} /></div>
      {f.people.people.length > 0 && (
        <label><FieldLabel>Für wen / Bereich</FieldLabel>
          <select className="field" value={form.personId} onChange={(e) => setForm({ ...form, personId: e.target.value })}>
            <option value="">Haushalt allgemein</option>
            {f.people.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select></label>
      )}
      <div className="grid grid-cols-2 gap-3">
        <label><FieldLabel>Pro Monat</FieldLabel>
          <input className="field num" inputMode="decimal" value={form.amount} placeholder="600" onChange={(e) => setForm({ ...form, amount: e.target.value })} /></label>
        <label><FieldLabel>Schon ausgegeben</FieldLabel>
          <input className="field num" inputMode="decimal" value={form.spent} placeholder="0" onChange={(e) => setForm({ ...form, spent: e.target.value })} /></label>
      </div>
      {editing && (
        <button type="button" className="min-h-[44px] text-[#FF6961] font-semibold"
          onClick={async () => { await f.handleDeleteBudget(editing.id); onClose(); }}>Budget löschen</button>
      )}
    </Sheet>
  );
};

export const Ringe = () => {
  const f = useFinance();
  const today = new Date();
  const rings = ringSummary(f.forecastInput, monthKey(today));
  const [sheet, setSheet] = useState<Budget | 'new' | null>(null);
  const [detail, setDetail] = useState<Budget | null>(null);

  return (
    <div className="flex flex-col gap-3">
      <ScreenTitle eyebrow={`${f.householdName} · ${monthLong(today)}`} title="Ringe" />
      <MemberChips />
      <div className="grid gap-3 desk:grid-cols-[320px_1fr] desk:items-start">
        <Card className="p-5 flex flex-col items-center gap-3 desk:sticky desk:top-8">
          <RingStack size={200} stroke={18} label="Ringe diesen Monat" values={rings.map((r) => ({ ring: r.ring, progress: r.progress }))}
            center={<><div className="text-[26px] font-extrabold num">{Math.round((rings.reduce((s, r) => s + r.paid, 0) / Math.max(1, rings.reduce((s, r) => s + r.planned, 0))) * 100)} %</div><div className="text-xs text-ink-muted">bezahlt</div></>} />
          <div className="w-full flex flex-col gap-1.5">
            {rings.map((r) => (
              <div key={r.ring} className="flex items-center gap-2 text-[14px]">
                <Dot color={RING_COLOR[r.ring]} size={9} />
                <span className="font-semibold flex-1">{RING_LABEL[r.ring]}</span>
                <span className="num text-ink-muted">{euro(r.paid)} von {euro(r.planned)}</span>
              </div>
            ))}
          </div>
          <div className="text-[13px] text-ink-muted text-center leading-relaxed">Jeder Ring zeigt, wie viel vom geplanten Monat schon bezahlt ist. Innen Muss (zahlt ihr immer), Mitte Kann (verschiebbar), außen Firma. Ein voller Ring heißt: Für diesen Monat ist alles erledigt.</div>
        </Card>
        <div className="flex flex-col gap-3">
          <BudgetOverview onOpen={setDetail} />
          {rings.map((r) => {
            const budgets = f.budgets.filter((b) => (b.ring || 'muss') === r.ring);
            return (
              <Card key={r.ring} className="overflow-hidden">
                <div className="flex items-center gap-2.5 px-4 pt-3 pb-1">
                  <Dot color={RING_COLOR[r.ring]} size={10} />
                  <span className="eyebrow">{RING_LABEL[r.ring]}</span>
                  <span className="ml-auto text-[17px] font-bold num">{euro(r.planned)}</span>
                </div>
                <div className="px-4 text-xs text-ink-muted pb-1 num">{euro(r.paid)} bezahlt</div>
                {r.groups.length === 0 && budgets.length === 0 && <div className="px-4 pb-3 text-sm text-ink-muted">Diesen Monat nichts geplant.</div>}
                {r.groups.map((g) => {
                  const b = budgets.find((x) => x.name === g.label);
                  return (
                    <Row key={g.label} onClick={b ? () => setSheet(b) : undefined} chevron={!!b} className="border-t border-white/[.08]">
                      <span className="flex-1 text-[15px]">{g.label} <span className="text-ink-muted text-[13px]">· {g.kind}</span></span>
                      <span className="font-semibold num">{euro(g.planned)}</span>
                    </Row>
                  );
                })}
              </Card>
            );
          })}
          <button type="button" onClick={() => setSheet('new')} className="glass rounded-[18px] min-h-[48px] font-semibold text-[15px]">+ Budget anlegen</button>
        </div>
      </div>
      {sheet && <BudgetSheet budget={sheet} onClose={() => setSheet(null)} />}
      <BudgetDetail budget={detail} onClose={() => setDetail(null)} onEdit={(b) => { setDetail(null); setSheet(b); }} />
    </div>
  );
};
