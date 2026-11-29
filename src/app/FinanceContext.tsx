import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Transaction } from '../types';
import { useBudgets } from '../hooks/useBudgets';
import { useTransactions } from '../hooks/useTransactions';
import { useProjects } from '../hooks/useProjects';
import { useAccounts } from '../hooks/useAccounts';
import { useBank } from '../hooks/useBank';
import { usePeople, useTodos } from '../hooks/useHousehold';
import { useFamilyMemberships } from '../context/FamilyContext';
import { transactionService } from '../services/TransactionService';
import type { ForecastInput } from '../core/forecast';

/**
 * Ein Ort für alle Daten der neuen Oberfläche.
 * Der Personen-Filter ("Ansicht für") gilt überall gleich.
 */
const useFinanceData = () => {
  const budgetsApi = useBudgets();
  const txApi = useTransactions(budgetsApi.budgets);
  const projectsApi = useProjects();
  const accountsApi = useAccounts();
  const family = useFamilyMemberships();
  const reloadAfterBank = useCallback(() => {
    txApi.reload();
    accountsApi.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const bank = useBank(reloadAfterBank);
  const peopleApi = usePeople();
  const todos = useTodos();

  // Automatischer Hinweis: Bankfreigabe läuft in den nächsten 14 Tagen ab
  useEffect(() => {
    for (const c of bank.connections) {
      if (!c.validUntil || c.status !== 'active') continue;
      const left = (Date.parse(c.validUntil) - Date.now()) / 86400000;
      if (left > 14) continue;
      todos.add(`Bankfreigabe ${c.aspspName} erneuern`, family.userFamilyId, {
        source: 'auto', autoKey: `consent:${c.id}:${c.validUntil.slice(0, 10)}`, dueDate: c.validUntil.slice(0, 10),
        note: 'Im Profil unter Bankkonten neu freigeben, sonst stoppt der automatische Abruf.',
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bank.connections]);
  const [person, setPerson] = useState<string>('overall');

  const matches = (t: Transaction) => {
    if (person === 'overall') return true;
    if (peopleApi.people.some((p) => p.id === person)) return t.personId === person;
    if (family.householdFamily && person === family.householdFamily.id) return t.familyId === family.householdFamily.id;
    return t.assignedTo === person;
  };

  const transactions = useMemo(
    () => txApi.allTransactions.filter(matches),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [txApi.allTransactions, person, family.householdFamily, peopleApi.people],
  );

  const kontoAccount = accountsApi.accounts.find((a) => a.kind === 'konto');
  const forecastInput: ForecastInput = {
    transactions,
    budgets: peopleApi.people.some((p) => p.id === person) ? budgetsApi.budgets.filter((b) => b.personId === person) : budgetsApi.budgets,
    isDone: (t) => transactionService.getEffectiveStatus(t) === 'completed',
    today: new Date(),
    balances: {
      konto: kontoAccount ? accountsApi.balanceOf('konto') : null,
      notgroschen: accountsApi.balanceOf('notgroschen'),
      steuer: accountsApi.balanceOf('steuer'),
    },
  };

  const toggleDone = async (t: Transaction) => {
    if (transactionService.getEffectiveStatus(t) === 'completed') await txApi.handleUnmarkCompleted(t.id);
    else await txApi.handleMarkCompleted(t.id, new Date().toISOString().slice(0, 10));
  };

  return {
    ...budgetsApi,
    ...projectsApi,
    tx: txApi,
    accounts: accountsApi,
    bank,
    people: peopleApi,
    todos,
    family,
    person,
    setPerson,
    transactions,
    forecastInput,
    toggleDone,
    householdName: family.householdFamily?.name || 'Mein Haushalt',
  };
};

type FinanceValue = ReturnType<typeof useFinanceData>;
const Ctx = createContext<FinanceValue | undefined>(undefined);

export const FinanceProvider = ({ children }: { children: ReactNode }) => (
  <Ctx.Provider value={useFinanceData()}>{children}</Ctx.Provider>
);

export const useFinance = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useFinance must be used within FinanceProvider');
  return v;
};
