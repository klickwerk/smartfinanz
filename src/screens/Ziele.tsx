import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../app/FinanceContext';
import { autonomy } from '../core/forecast';
import { AccountKind, ACCOUNT_LABELS } from '../hooks/useAccounts';
import { Card, FieldLabel, Pill, PrimaryButton, ScreenTitle, Sheet } from '../ui/Glass';
import { SingleRing } from '../ui/RingStack';
import { euro, longDate, parseEuro } from '../ui/format';
import type { FinancialProject } from '../types';

const AUTONOMY_GOAL = 6; // Monate
// SVS-Fälligkeiten (Ende Februar, Mai, August, November)
const SVS_DUE = [[1, 28], [4, 31], [7, 31], [10, 30]] as const;

const nextSvsDates = (today: Date) => {
  const out: Date[] = [];
  for (let y = today.getFullYear(); out.length < 4; y++) {
    for (const [m, d] of SVS_DUE) {
      const date = new Date(y, m, d);
      if (date >= today && out.length < 4) out.push(date);
    }
  }
  return out;
};

const Bar = ({ value, color }: { value: number; color: string }) => (
  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
    <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color, boxShadow: `0 0 10px ${color}` }} />
  </div>
);

type SheetState =
  | { type: 'account'; kind: AccountKind }
  | { type: 'goal'; goal: FinancialProject | null }
  | { type: 'deposit'; goal: FinancialProject }
  | null;

export const Ziele = ({ embedded }: { embedded?: boolean } = {}) => {
  const f = useFinance();
  const { user } = useAuth();
  const today = new Date();
  const a = autonomy(f.forecastInput);
  const target = a.mussPerMonth * AUTONOMY_GOAL;
  const topf = f.accounts.balanceOf('steuer');
  const [sheet, setSheet] = useState<SheetState>(null);
  const [value, setValue] = useState('');
  const [goal, setGoal] = useState({ title: '', target: '', due: '' });

  const open = (s: SheetState) => {
    setValue(s?.type === 'account' ? String(f.accounts.balanceOf(s.kind) || '') : '');
    if (s?.type === 'goal') setGoal(s.goal ? { title: s.goal.title, target: String(s.goal.targetAmount), due: s.goal.dueDate } : { title: '', target: '', due: '' });
    setSheet(s);
  };

  const save = async () => {
    if (!sheet) return;
    if (sheet.type === 'account') {
      const v = parseEuro(value);
      if (Number.isFinite(v)) await f.accounts.setBalance(sheet.kind, v, f.family.userFamilyId);
    } else if (sheet.type === 'deposit') {
      const v = parseEuro(value);
      if (v > 0 && user) await f.handleTransferToProject(sheet.goal.id, v, user.id);
    } else {
      const t = parseEuro(goal.target);
      if (!goal.title.trim() || !(t > 0)) return;
      const base = sheet.goal;
      const payload: Omit<FinancialProject, 'id'> = {
        title: goal.title.trim(), description: base?.description || '', targetAmount: t, currentAmount: base?.currentAmount || 0,
        dueDate: goal.due || new Date(today.getFullYear() + 1, today.getMonth(), 1).toISOString().slice(0, 10),
        participants: base?.participants || [], status: base?.status || 'active', category: base?.category || 'Ziel',
        currency: 'EUR', familyId: base?.familyId ?? f.family.userFamilyId, history: base?.history || [],
      };
      if (base) await f.handleEditProject(base.id, payload);
      else await f.handleAddProject(payload);
    }
    setSheet(null);
  };

  const months = a.months;
  return (
    <div className="flex flex-col gap-3">
      {!embedded && <ScreenTitle eyebrow={f.householdName} title="Ziele" />}
      <div className="grid gap-3 desk:grid-cols-2 desk:items-start">
        <Card className="p-[18px] flex flex-col gap-3">
          <div className="flex items-center gap-4">
            <SingleRing size={112} stroke={13} label="Autonomie" color="#30D158" progress={months ? months / AUTONOMY_GOAL : 0}
              center={<><div className="text-[22px] font-extrabold num">{months === null ? '–' : months.toLocaleString('de-AT', { maximumFractionDigits: 1 })}</div><div className="text-[12px] text-ink-muted">Monate</div></>} />
            <div className="flex-1">
              <div className="eyebrow text-plus">Finanzielle Autonomie</div>
              <div className="text-[20px] font-extrabold tracking-[-.02em] leading-tight mt-1">Ziel: {AUTONOMY_GOAL} Monate frei</div>
              <div className="text-[13px] text-ink-muted leading-snug mt-1">So lange zahlen eure Rücklagen den Muss-Ring – ganz ohne Einnahmen.</div>
            </div>
          </div>
          <div className="flex justify-between text-[13px] num"><span className="text-ink-muted">Rücklage {euro(a.reserves)} von {euro(target)}</span></div>
          <button type="button" onClick={() => open({ type: 'account', kind: 'notgroschen' })} className="glass-inset rounded-[14px] min-h-[44px] text-[15px] font-semibold">Notgroschen eintragen</button>
        </Card>

        <Card className="p-4 flex flex-col gap-2.5">
          <div className="flex justify-between items-center">
            <div className="eyebrow text-topf">SVS- & Steuer-Topf</div>
            <Pill tone="topf">Schätzung</Pill>
          </div>
          <div className="text-[30px] font-extrabold tracking-[-.03em] num">{euro(topf)}</div>
          <div className="text-[13px] text-ink-soft leading-snug">Nächste SVS-Termine:</div>
          <div className="flex gap-1.5 flex-wrap">
            {nextSvsDates(today).map((d) => <Pill key={d.toISOString()}>{d.toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit' })}</Pill>)}
          </div>
          <PrimaryButton type="button" className="min-h-[44px] text-[15px]" onClick={() => open({ type: 'account', kind: 'steuer' })}>Stand eintragen</PrimaryButton>
        </Card>
      </div>

      {f.projects.map((p) => (
        <Card key={p.id} className="px-4 py-3.5 flex flex-col gap-2">
          <button type="button" onClick={() => open({ type: 'goal', goal: p })} className="flex justify-between text-left gap-2">
            <div className="text-[15px] font-bold">{p.title}</div>
            <div className="text-[13px] text-ink-muted">bis {longDate(p.dueDate)}</div>
          </button>
          <Bar value={p.targetAmount ? p.currentAmount / p.targetAmount : 0} color="#F6CF7A" />
          <div className="flex justify-between items-center text-[13px] num">
            <span><b>{euro(p.currentAmount)}</b> <span className="text-ink-muted">von {euro(p.targetAmount)}</span></span>
            <button type="button" onClick={() => open({ type: 'deposit', goal: p })} className="text-link font-semibold min-h-[40px] px-2">Einzahlen</button>
          </div>
          <div className="text-[13px] text-ink-muted num">{(() => {
            const left = Math.max(0, p.targetAmount - p.currentAmount);
            const months = Math.max(1, Math.round((Date.parse(`${p.dueDate}T00:00:00`) - Date.now()) / (30.44 * 86400000)));
            return left <= 0 ? 'Ziel erreicht 🎉' : `Jeden Monat ${euro(Math.ceil(left / months / 5) * 5)} zurücklegen (noch ${months} ${months === 1 ? 'Monat' : 'Monate'})`;
          })()}
          </div>
        </Card>
      ))}
      <button type="button" onClick={() => open({ type: 'goal', goal: null })} className="glass rounded-[18px] min-h-[48px] font-semibold text-[15px]">+ Neues Ziel</button>

      <Sheet open={!!sheet} onClose={() => setSheet(null)}
        title={sheet?.type === 'account' ? ACCOUNT_LABELS[sheet.kind] : sheet?.type === 'deposit' ? 'Einzahlen' : sheet?.type === 'goal' && sheet.goal ? 'Ziel' : 'Neues Ziel'}
        actions={<button type="button" onClick={save} className="text-link font-bold text-[16px] min-h-[44px]">Sichern</button>}>
        {sheet?.type === 'goal' ? (
          <>
            <label><FieldLabel>Wofür sparst du?</FieldLabel><input className="field" value={goal.title} placeholder="z. B. Sommerurlaub" onChange={(e) => setGoal({ ...goal, title: e.target.value })} /></label>
            <div className="grid grid-cols-2 gap-3">
              <label><FieldLabel>Ziel</FieldLabel><input className="field num" inputMode="decimal" value={goal.target} placeholder="2.000" onChange={(e) => setGoal({ ...goal, target: e.target.value })} /></label>
              <label><FieldLabel>Bis</FieldLabel><input className="field" type="date" value={goal.due} onChange={(e) => setGoal({ ...goal, due: e.target.value })} /></label>
            </div>
            {sheet.goal && (
              <button type="button" className="min-h-[44px] text-[#FF6961] font-semibold" onClick={async () => { await f.handleDeleteProject(sheet.goal!.id); setSheet(null); }}>Ziel löschen</button>
            )}
          </>
        ) : (
          <label>
            <FieldLabel>{sheet?.type === 'deposit' ? `Wie viel legst du für „${sheet.goal.title}“ zur Seite?` : 'Aktueller Stand'}</FieldLabel>
            <input className="field num" inputMode="decimal" autoFocus value={value} placeholder="z. B. 300" onChange={(e) => setValue(e.target.value)} />
          </label>
        )}
      </Sheet>
    </div>
  );
};
