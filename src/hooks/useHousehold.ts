import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';

export type PersonKind = 'person' | 'firma' | 'tier';
export interface HouseholdPerson { id: string; name: string; kind: PersonKind }

export interface FinanceTodo {
  id: string;
  title: string;
  note: string | null;
  dueDate: string | null;
  status: 'open' | 'answered' | 'done';
  answer: string | null;
  source: 'manual' | 'claude' | 'auto';
  createdAt: string;
}

/** Personen & Bereiche ohne eigenes Login (Finn, Alex, Klickwerk …). */
export const usePeople = () => {
  const { user } = useAuth();
  const [people, setPeople] = useState<HouseholdPerson[]>([]);
  const load = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase.from('household_people').select('id, name, kind').order('created_at');
    if (error) console.error('Personen laden:', error.message);
    setPeople((data || []) as HouseholdPerson[]);
  }, [user]);
  useEffect(() => { load(); }, [load]);

  const add = async (name: string, kind: PersonKind, familyId: string | null) => {
    const { error } = await supabase.from('household_people').insert({ name: name.trim(), kind, family_id: familyId });
    if (error) console.error('Person anlegen:', error.message);
    await load();
  };
  const rename = async (id: string, name: string) => {
    await supabase.from('household_people').update({ name: name.trim() }).eq('id', id);
    await load();
  };
  const remove = async (id: string) => {
    await supabase.from('household_people').delete().eq('id', id);
    await load();
  };
  const nameOf = (id: string | null | undefined) => people.find((p) => p.id === id)?.name ?? null;
  return { people, add, rename, remove, nameOf, reload: load };
};

/** "Zu klären": offene Fragen rund ums Geld. */
export const useTodos = () => {
  const { user } = useAuth();
  const [todos, setTodos] = useState<FinanceTodo[]>([]);
  const load = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase.from('finance_todos')
      .select('id, title, note, due_date, status, source, created_at, answer').in('status', ['open', 'answered'])
      .order('due_date', { ascending: true, nullsFirst: false }).order('created_at');
    if (error) console.error('Zu klären laden:', error.message);
    setTodos((data || []).map((r: any) => ({
      id: r.id, title: r.title, note: r.note, dueDate: r.due_date, status: r.status, source: r.source, createdAt: r.created_at, answer: r.answer,
    })));
  }, [user]);
  useEffect(() => { load(); }, [load]);

  const add = async (title: string, familyId: string | null, extra: { note?: string; dueDate?: string | null; source?: FinanceTodo['source']; autoKey?: string } = {}) => {
    const row = {
      title: title.trim(), note: extra.note || null, due_date: extra.dueDate || null, source: extra.source || 'manual',
      auto_key: extra.autoKey || null, family_id: familyId,
    };
    // Automatische Hinweise nur einmal anlegen (eindeutiger auto_key)
    const { error } = extra.autoKey
      ? await supabase.from('finance_todos').upsert(row, { onConflict: 'created_by,auto_key', ignoreDuplicates: true })
      : await supabase.from('finance_todos').insert(row);
    if (error) console.error('Zu klären anlegen:', error.message);
    await load();
  };
  const update = async (id: string, patch: { title?: string; note?: string | null; dueDate?: string | null }) => {
    await supabase.from('finance_todos').update({
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.note !== undefined ? { note: patch.note || null } : {}),
      ...(patch.dueDate !== undefined ? { due_date: patch.dueDate || null } : {}),
    }).eq('id', id);
    await load();
  };
  /** Antwort für Claude hinterlegen: Claude liest sie über die Verbindung und arbeitet den Punkt ab. */
  const answer = async (id: string, text: string) => {
    await supabase.from('finance_todos').update({ answer: text.trim(), status: 'answered' }).eq('id', id);
    await load();
  };
  const done = async (id: string) => {
    setTodos((list) => list.filter((t) => t.id !== id));
    await supabase.from('finance_todos').update({ status: 'done', done_at: new Date().toISOString() }).eq('id', id);
  };
  return { todos, add, update, answer, done, reload: load };
};
