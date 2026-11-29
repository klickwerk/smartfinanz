import { useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import type { FinanceTodo } from '../hooks/useHousehold';
import { Card, Divider, FieldLabel, Pill, Sheet } from '../ui/Glass';
import { IconCheck } from '../ui/icons';
import { dayNum, monthShort } from '../ui/format';

const SOURCE: Record<FinanceTodo['source'], string> = { manual: '', claude: 'von Claude', auto: 'automatisch' };

/** Heute → "Zu klären": offene Geldfragen, abhaken wenn geklärt. */
export const ZuKlaeren = () => {
  const f = useFinance();
  const [edit, setEdit] = useState<FinanceTodo | 'new' | null>(null);
  const [form, setForm] = useState({ title: '', note: '', due: '', answer: '' });
  const [showAll, setShowAll] = useState(false);
  const list = showAll ? f.todos.todos : f.todos.todos.slice(0, 5);
  const today = new Date().toISOString().slice(0, 10);

  const open = (t: FinanceTodo | 'new') => {
    setForm(t === 'new' ? { title: '', note: '', due: '', answer: '' } : { title: t.title, note: t.note || '', due: t.dueDate || '', answer: t.answer || '' });
    setEdit(t);
  };
  const save = async () => {
    if (!form.title.trim() || !edit) return;
    if (edit === 'new') await f.todos.add(form.title, f.family.userFamilyId, { note: form.note, dueDate: form.due || null });
    else await f.todos.update(edit.id, { title: form.title, note: form.note, dueDate: form.due || null });
    setEdit(null);
  };

  return (
    <Card className="rounded-[26px] overflow-hidden">
      <div className="px-4 pt-3.5 pb-1 flex items-center">
        <span className="text-[15px] font-bold flex-1">Zu klären</span>
        <button type="button" onClick={() => open('new')} className="text-link text-[14px] font-semibold min-h-[44px] px-1">+ Neu</button>
      </div>
      {f.todos.todos.length === 0 && <div className="px-4 pb-4 text-sm text-ink-muted">Alles geklärt. Offene Fragen zu Geld kannst du hier sammeln.</div>}
      {list.map((t, i) => (
        <div key={t.id}>
          {i > 0 && <Divider inset={16} />}
          <div className="flex items-center gap-3 px-4 py-2.5">
            <button type="button" onClick={() => open(t)} className="flex-1 min-w-0 text-left min-h-[44px]">
              <div className="text-[15px] font-semibold">{t.title}</div>
              <div className="text-xs text-ink-muted flex flex-wrap gap-x-2">
                {t.dueDate && <span className={t.dueDate < today ? 'text-firma-light' : ''}>bis {dayNum(t.dueDate)}. {monthShort(t.dueDate)}</span>}
                {t.note && <span className="truncate max-w-full">{t.note}</span>}
                {t.status === 'answered' ? <span className="text-[#D7A8FF]">beantwortet · Claude arbeitet es ab</span> : SOURCE[t.source] && <span>{SOURCE[t.source]}</span>}
              </div>
            </button>
            <button type="button" onClick={() => f.todos.done(t.id)} aria-label={`${t.title} erledigt`}
              className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 border border-white/25 text-transparent hover:text-white/70">
              <IconCheck size={16} />
            </button>
          </div>
        </div>
      ))}
      {f.todos.todos.length > 5 && (
        <button type="button" onClick={() => setShowAll(!showAll)} className="w-full text-[14px] text-link font-semibold py-3 border-t border-white/[.08]">
          {showAll ? 'Weniger zeigen' : `Alle ${f.todos.todos.length} zeigen`}
        </button>
      )}

      <Sheet open={!!edit} onClose={() => setEdit(null)} title={edit === 'new' ? 'Neu zu klären' : 'Zu klären'}
        actions={<button type="button" disabled={!form.title.trim()} onClick={save} className="text-link font-bold text-[16px] min-h-[44px] disabled:opacity-40">Sichern</button>}>
        <label><FieldLabel>Was ist offen?</FieldLabel>
          <input className="field" autoFocus value={form.title} placeholder="z. B. Vignette-Preis 2027 prüfen" onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
        <label><FieldLabel>Notiz</FieldLabel>
          <textarea className="field min-h-[90px]" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
        <label><FieldLabel>Bis wann (optional)</FieldLabel>
          <input className="field" type="date" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} /></label>
        {edit && edit !== 'new' && (
          <label><FieldLabel>Antwort für Claude</FieldLabel>
            <textarea className="field min-h-[90px]" value={form.answer} placeholder="z. B. Das ist Alex' Handy, läuft bis 2028, bitte als Fixkosten Klickwerk eintragen."
              onChange={(e) => setForm({ ...form, answer: e.target.value })} /></label>
        )}
        {edit && edit !== 'new' && form.answer.trim() && (
          <button type="button" className="min-h-[48px] rounded-2xl bg-[rgba(191,90,242,.22)] text-[#E5C6FF] font-bold"
            onClick={async () => { await f.todos.answer(edit.id, form.answer); setEdit(null); }}>
            An Claude übergeben
          </button>
        )}
        {edit && edit !== 'new' && (
          <div className="flex gap-2 items-center">
            {SOURCE[edit.source] && <Pill>{SOURCE[edit.source]}</Pill>}
            <button type="button" className="ml-auto text-plus font-semibold min-h-[44px]" onClick={async () => { await f.todos.done(edit.id); setEdit(null); }}>Als geklärt abhaken</button>
          </div>
        )}
      </Sheet>
    </Card>
  );
};
