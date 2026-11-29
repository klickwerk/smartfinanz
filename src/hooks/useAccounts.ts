import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';

export type AccountKind = 'konto' | 'notgroschen' | 'steuer' | 'ruecklagen';

export interface Account {
  id: string;
  name: string;
  kind: AccountKind;
  balance: number;
  familyId: string | null;
  updatedAt: string;
}

export const ACCOUNT_LABELS: Record<AccountKind, string> = {
  konto: 'Konto',
  notgroschen: 'Polster',
  steuer: 'Steuer-Topf',
  ruecklagen: 'Rücklagen-Topf',
};

/** Konto, Polster und Steuer-Topf – die Startwerte für "Frei" und "Autonomie". */
export const useAccounts = () => {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) {
      setAccounts([]);
      setLoading(false);
      return;
    }
    const { data, error } = await supabase.from('accounts').select('*').order('created_at');
    if (error) console.error('Error fetching accounts:', error.message);
    setAccounts(
      (data || []).map((row: any) => ({
        id: row.id,
        name: row.name,
        kind: row.kind,
        balance: Number(row.balance) || 0,
        familyId: row.family_id,
        updatedAt: row.updated_at,
      })),
    );
    setLoading(false);
  }, [user]);

  useEffect(() => {
    load();
  }, [load]);

  /** Setzt den Stand eines Kontos; legt es an, falls es diese Art noch nicht gibt. */
  const setBalance = async (kind: AccountKind, balance: number, familyId: string | null) => {
    const existing = accounts.find((a) => a.kind === kind);
    const { error } = existing
      ? await supabase.from('accounts').update({ balance }).eq('id', existing.id)
      : await supabase.from('accounts').insert({ name: ACCOUNT_LABELS[kind], kind, balance, family_id: familyId });
    if (error) {
      console.error('Error saving account:', error.message);
      return false;
    }
    await load();
    return true;
  };

  const balanceOf = (kind: AccountKind) =>
    accounts.filter((a) => a.kind === kind).reduce((sum, a) => sum + a.balance, 0);

  return { accounts, loading, setBalance, balanceOf, reload: load };
};
