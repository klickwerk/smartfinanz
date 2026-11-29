import { useState } from 'react';
import { useFinance } from '../app/FinanceContext';
import { openWindowStart, toItem } from '../core/forecast';
import type { BankItem } from '../hooks/useBank';
import type { FinanceTodo } from '../hooks/useHousehold';
import { Card, FieldLabel, Pill, Sheet } from '../ui/Glass';
import { IconCheck } from '../ui/icons';
import { dayNum, euro, monthShort } from '../ui/format';
import type { Transaction } from '../types';
import { AssignSheet } from './AssignSheet';
import { MonatsabschlussSheet, useMonthClosing } from './Monatsabschluss';
import { findDuplicates } from '../core/duplicates';
import { showToast } from '../ui/toast';

const readDismissed = (): string[] => { try { return JSON.parse(localStorage.getItem('fb-dup-ok') || '[]'); } catch { return []; } };

const SOURCE: Record<FinanceTodo['source'], string> = { manual: '', claude: 'von Claude', auto: 'automatisch' };

type Entry =
  | { kind: 'faellig'; key: string; date: string; t: Transaction; amount: number; title: string }
  | { kind: 'bank'; key: string; date: string; b: BankItem }
  | { kind: 'frage'; key: string; date: string; todo: FinanceTodo }
  | { kind: 'pruefen'; key: string; date: string; count: number }
  | { kind: 'abschluss'; key: string; date: string }
  | { kind: 'dublette'; key: string; date: string; a: Transaction; b: Transaction };

/** Liefert die offenen Punkte, damit Heute den Zähler und den Ruhig-schlafen-Check kennt. */
export function useEingang() {
  const f = useFinance();
  const today = new Date().toISOString().slice(0, 10);
  const from = openWindowStart(new Date()).toISOString().slice(0, 10);
  const overdue: Entry[] = f.forecastInput.transactions
    .filter((t) => t.date && !t.isBudgetTransaction && t.date < today && t.date >= from)
    .map((t) => toItem(t, f.forecastInput.isDone, f.forecastInput.today))
    .filter((i) => !i.done)
    .map((i) => ({ kind: 'faellig' as const, key: `f:${i.id}`, date: i.date!, t: i.source, amount: i.amount, title: i.title }));
  const bank: Entry[] = f.bank.inbox.map((b) => ({ kind: 'bank' as const, key: `b:${b.id}`, date: b.bookingDate, b }));
  const closing = useMonthClosing();
  const abschluss: Entry[] = closing.due ? [{ kind: 'abschluss' as const, key: `a:${closing.month}`, date: new Date().toISOString().slice(0, 10) }] : [];
  const [dupOk, setDupOk] = useState<string[]>(readDismissed);
  const dups: Entry[] = findDuplicates(f.tx.allTransactions)
    .map(([a, b]) => ({ kind: 'dublette' as const, key: `d:${a.id}:${b.id}`, date: a.date, a, b }))
    .filter((d) => !dupOk.includes(d.key));
  const fragen: Entry[] = f.todos.todos.map((t) => ({ kind: 'frage' as const, key: `q:${t.id}`, date: t.dueDate || t.createdAt.slice(0, 10), todo: t }));
  // Überfälliges zuerst, dann Fragen mit Datum, dann Bank
  const entries = [...abschluss, ...dups, ...overdue.sort((a, b) => a.date.localeCompare(b.date)), ...fragen.sort((a, b) => a.date.localeCompare(b.date)), ...bank];
  return { entries, closing, okDup: (k: string) => { const n = [...dupOk, k]; setDupOk(n); try { localStorage.setItem('fb-dup-ok', JSON.stringify(n)); } catch { /* egal */ } }, overdue: overdue.length, bank: bank.length, fragen: fragen.length };
}

/** Heute → Zu erledigen: ein Eingang für Überfälliges, offene Fragen und neue Bankumsätze. Leer = unsichtbar. */
export const Eingang = ({ onEdit }: { onEdit: (t: Transaction) => void }) => {
  const f = useFinance();
  const { entries, closing, okDup } = useEingang();
  const [closingOpen, setClosingOpen] = useState(false);
  const [all, setAll] = useState(false);
  const [bankItem, setBankItem] = useState<BankItem | null>(null);
  const [todo, setTodo] = useState<FinanceTodo | 'new' | null>(null);
  const [form, setForm] = useState({ title: '', note: '', due: '', answer: '' });
  const shown = all ? entries : entries.slice(0, 5);

  const openTodo = (t: FinanceTodo | 'new') => {
    setForm(t === 'new' ? { title: '', note: '', due: '', answer: '' } : { title: t.title, note: t.note || '', due: t.dueDate || '', answer: t.answer || '' });
    setTodo(t);
  };
  const saveTodo = async () => {
    if (!form.title.trim() || !todo) return;
    if (todo === 'new') await f.todos.add(form.title, f.family.userFamilyId, { note: form.note, dueDate: form.due || null });
    else await f.todos.update(todo.id, { title: form.title, note: form.note, dueDate: form.due || null });
    setTodo(null);
  };

  const sheets = (
    <>
      <AssignSheet target={bankItem} onClose={() => setBankItem(null)} />
      <MonatsabschlussSheet c={closing} open={closingOpen} onClose={() => setClosingOpen(false)} />
      <Sheet open={!!todo} onClose={() => setTodo(null)} title={todo === 'new' ? 'Neue Frage' : 'Zu klären'}
        actions={<button type="button" disabled={!form.title.trim()} onClick={saveTodo} className="text-link font-bold text-[16px] min-h-[44px] disabled:opacity-40">Sichern</button>}>
        <label><FieldLabel>Was ist offen?</FieldLabel>
          <input className="field" autoFocus value={form.title} placeholder="z. B. Vignette-Preis 2027 prüfen" onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
        <label><FieldLabel>Notiz</FieldLabel>
          <textarea className="field min-h-[90px]" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></label>
        <label><FieldLabel>Bis wann (optional)</FieldLabel>
          <input className="field" type="date" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} /></label>
        {todo && todo !== 'new' && (
          <label><FieldLabel>Antwort für Claude</FieldLabel>
            <textarea className="field min-h-[90px]" value={form.answer} placeholder="z. B. Das ist Alex' Handy, läuft bis 2028, bitte als Fixkosten Klickwerk eintragen."
              onChange={(e) => setForm({ ...form, answer: e.target.value })} /></label>
        )}
        {todo && todo !== 'new' && form.answer.trim() && (
          <button type="button" className="min-h-[48px] rounded-2xl bg-[rgba(191,90,242,.22)] text-[#E5C6FF] font-bold"
            onClick={async () => { await f.todos.answer(todo.id, form.answer); setTodo(null); }}>An Claude übergeben</button>
        )}
        {todo && todo !== 'new' && (
          <div className="flex gap-2 items-center">
            {SOURCE[todo.source] && <Pill>{SOURCE[todo.source]}</Pill>}
            <button type="button" className="ml-auto text-plus font-semibold min-h-[44px]" onClick={async () => { await f.todos.done(todo.id); setTodo(null); }}>Als geklärt abhaken</button>
          </div>
        )}
      </Sheet>
    </>
  );

  if (entries.length === 0) {
    return (
      <>
        <button type="button" onClick={() => openTodo('new')} className="self-start text-[14px] text-ink-muted hover:text-ink min-h-[40px] px-1">+ Frage notieren</button>
        {sheets}
      </>
    );
  }

  return (
    <Card className="rounded-[26px] overflow-hidden">
      <div className="px-4 pt-3.5 pb-1 flex items-center gap-2">
        <span className="text-[16px] font-bold flex-1">Zu erledigen <span className="text-ink-muted font-semibold">({entries.length})</span></span>
        <button type="button" onClick={() => openTodo('new')} className="text-link text-[14px] font-semibold min-h-[44px] px-1">+ Frage</button>
      </div>
      {shown.map((e) => (
        <div key={e.key} className="flex items-center gap-3 px-4 py-2.5 border-t border-white/[.08] first-of-type:border-t-0">
          <div className="w-[34px] text-center flex-shrink-0">
            <div className="text-[16px] font-bold num">{dayNum(e.date)}</div>
            <div className="text-xs font-bold text-ink-muted">{monthShort(e.date)}</div>
          </div>
          {e.kind === 'faellig' && (
            <>
              <button type="button" onClick={() => onEdit(e.t)} className="flex-1 min-w-0 text-left min-h-[44px]">
                <div className="text-[15px] font-semibold truncate">{e.title}</div>
                <div className="text-xs text-firma-light">überfällig · bezahlt? Dann abhaken</div>
              </button>
              <span className="text-[15px] font-semibold num">{e.t.type === 'income' ? '+' : '−'}{euro(e.amount)}</span>
              <button type="button" onClick={() => f.toggleDone(e.t)} aria-label={`${e.title} erledigt`}
                className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 border border-white/25 text-transparent hover:text-white/70"><IconCheck size={16} /></button>
            </>
          )}
          {e.kind === 'bank' && (
            <>
              <button type="button" onClick={() => setBankItem(e.b)} className="flex-1 min-w-0 text-left min-h-[44px]">
                <div className="text-[15px] font-semibold truncate">{e.b.counterparty || e.b.remittance || 'Bankumsatz'}</div>
                <div className="text-xs text-ink-muted">neu von der Bank · tippen zum Zuordnen</div>
              </button>
              <span className={`text-[15px] font-semibold num ${e.b.amount > 0 ? 'text-plus' : ''}`}>{e.b.amount > 0 ? '+' : '−'}{euro(Math.abs(e.b.amount))}</span>
              <button type="button" onClick={() => f.bank.resolve(e.b.id, 'ignored')} className="text-xs text-ink-muted px-1 min-h-[44px]">Ignorieren</button>
            </>
          )}
          {e.kind === 'dublette' && (
            <>
              <button type="button" onClick={() => onEdit(e.b)} className="flex-1 min-w-0 text-left min-h-[44px]">
                <div className="text-[15px] font-semibold truncate">Doppelt? {e.a.title}</div>
                <div className="text-xs text-ink-muted">zweimal im Plan ({euro(Math.abs(e.a.amount))} · {euro(Math.abs(e.b.amount))})</div>
              </button>
              <button type="button" onClick={async () => { const { id, ...rest } = e.b; await f.tx.handleDeleteTransaction(id); okDup(e.key); showToast('Zusammengeführt', { label: 'Rückgängig', run: () => { f.tx.handleAddTransaction(rest); } }); }}
                className="text-[13px] text-link font-semibold px-1 min-h-[44px]">Zusammenführen</button>
              <button type="button" onClick={() => okDup(e.key)} className="text-xs text-ink-muted px-1 min-h-[44px]">Passt</button>
            </>
          )}
          {e.kind === 'abschluss' && (
            <button type="button" onClick={() => setClosingOpen(true)} className="flex-1 min-w-0 text-left min-h-[44px]">
              <div className="text-[15px] font-semibold truncate">Monatsabschluss {closing.label}</div>
              <div className="text-xs text-[#D7A8FF]">{closing.open > 0 ? `${closing.open} Schritte: Steuer-Topf, Rücklagen & Co.` : 'Alles erledigt, nur noch abschließen'}</div>
            </button>
          )}
          {e.kind === 'pruefen' && (
            <a href="#/pruefen" className="flex-1 min-w-0 min-h-[44px] flex flex-col justify-center">
              <span className="text-[15px] font-semibold">{e.count} {e.count === 1 ? 'Buchung' : 'Buchungen'} diesen Monat prüfen</span>
              <span className="text-xs text-ink-muted">Kurz durchsehen, ob alles richtig zugeordnet ist</span>
            </a>
          )}
          {e.kind === 'frage' && (
            <>
              <button type="button" onClick={() => openTodo(e.todo)} className="flex-1 min-w-0 text-left min-h-[44px]">
                <div className="text-[15px] font-semibold truncate">{e.todo.title}</div>
                <div className="text-xs text-ink-muted truncate">{e.todo.status === 'answered' ? <span className="text-[#D7A8FF]">beantwortet · Claude arbeitet es ab</span> : e.todo.note || 'offene Frage'}</div>
              </button>
              <button type="button" onClick={() => f.todos.done(e.todo.id)} aria-label={`${e.todo.title} geklärt`}
                className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 border border-white/25 text-transparent hover:text-white/70"><IconCheck size={16} /></button>
            </>
          )}
        </div>
      ))}
      {entries.length > 5 && (
        <button type="button" onClick={() => setAll(!all)} className="w-full text-[14px] text-link font-semibold py-3 border-t border-white/[.08]">
          {all ? 'Weniger zeigen' : `Alle ${entries.length} zeigen`}
        </button>
      )}
      {sheets}
    </Card>
  );
};
