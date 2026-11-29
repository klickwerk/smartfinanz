import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Transaction } from '../types';
import { useBudgets } from '../hooks/useBudgets';
import { useTransactions } from '../hooks/useTransactions';
import { useProjects } from '../hooks/useProjects';
import { useAccounts } from '../hooks/useAccounts';
import { useBank } from '../hooks/useBank';
import { usePeople, useTodos } from '../hooks/useHousehold';
import { useFamilyMemberships } from '../context/FamilyContext';
import { transactionService } from '../services/TransactionService';
import { monthKey, type ForecastInput } from '../core/forecast';
import { spielraum } from '../core/spielraum';
import { classifyOpen } from './bankClassify';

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
  // Offene Bankumsätze automatisch einordnen: beim Öffnen und nach jedem Abruf
  const classifiedFor = useRef<string>('');
  useEffect(() => {
    const ready = !txApi.isLoading && budgetsApi.budgets.length > 0;
    const key = `${bank.syncVersion}:${peopleApi.people.length}:${budgetsApi.budgets.length}`;
    if (!ready || classifiedFor.current === key) return;
    classifiedFor.current = key;
    classifyOpen({ planned: txApi.transactions, budgets: budgetsApi.budgets, people: peopleApi.people })
      .then((n) => { if (n > 0) bank.reload(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bank.syncVersion, txApi.isLoading, budgetsApi.budgets.length, peopleApi.people.length]);

  // Budgets mit dem tatsächlichen Verbrauch aus der Bank (laufender Monat)
  const thisMonth = monthKey(new Date());
  const liveBudgets = useMemo(
    () => budgetsApi.budgets.map((b) => {
      const fromBank = bank.budgetActuals.get(b.id)?.get(thisMonth);
      return fromBank === undefined && bank.connections.length === 0 ? b : { ...b, spentAmount: Math.max(0, fromBank || 0) };
    }),
    [budgetsApi.budgets, bank.budgetActuals, bank.connections.length, thisMonth],
  );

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
  const forecastInput: ForecastInput = useMemo(() => ({
    transactions,
    budgets: peopleApi.people.some((p) => p.id === person) ? liveBudgets.filter((b) => b.personId === person) : liveBudgets,
    isDone: (t) => transactionService.getEffectiveStatus(t) === 'completed',
    today: new Date(),
    balances: {
      konto: kontoAccount ? accountsApi.balanceOf('konto') : null,
      notgroschen: accountsApi.balanceOf('notgroschen'),
      steuer: accountsApi.balanceOf('steuer'),
    },
  }),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [transactions, liveBudgets, person, peopleApi.people, accountsApi.accounts]);

  // 12-Monats-Vorschau gilt immer für den ganzen Haushalt (ein Kontostand), unabhängig vom Personen-Filter
  const spielraumAll = useMemo(
    () => spielraum({ ...forecastInput, transactions: txApi.allTransactions, budgets: liveBudgets }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [txApi.allTransactions, liveBudgets, forecastInput.balances.konto],
  );

  const toggleDone = async (t: Transaction) => {
    if (transactionService.getEffectiveStatus(t) === 'completed') await txApi.handleUnmarkCompleted(t.id);
    else await txApi.handleMarkCompleted(t.id, new Date().toISOString().slice(0, 10));
  };

  return {
    ...budgetsApi,
    ...projectsApi,
    budgets: liveBudgets,
    spielraum: spielraumAll,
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
