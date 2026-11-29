import { describe, expect, it } from 'vitest';
import { matchPlanned, normalizeTransaction, pickBalance, suggestBooking } from './bank.ts';
import type { Transaction } from './types.ts';

const planned = (id: string, title: string, amount: number, date: string, over: Partial<Transaction> = {}): Transaction => ({
  id, title, amount, date, category: title, type: amount >= 0 ? 'income' : 'expense', currency: 'EUR', status: 'pending', ...over,
});

describe('normalizeTransaction', () => {
  it('signs debits negative, picks the counterparty and a stable key', () => {
    const t = normalizeTransaction({
      entry_reference: 'E1', transaction_id: 'T1', transaction_amount: { amount: '950.00', currency: 'EUR' },
      credit_debit_indicator: 'DBIT', booking_date: '2026-12-01', creditor: { name: 'Hausverwaltung GmbH' },
      remittance_information: ['Miete Dez'], status: 'BOOK',
    })!;
    expect(t).toMatchObject({ external_key: 'E1', amount: -950, counterparty: 'Hausverwaltung GmbH', remittance: 'Miete Dez', booking_date: '2026-12-01' });
  });

  it('builds a deterministic hash key when the bank sends no ids and skips broken rows', () => {
    const raw = { transaction_amount: { amount: '2400', currency: 'EUR' }, credit_debit_indicator: 'CRDT', booking_date: '2026-12-10', debtor: { name: 'Schaumstoff Müller' } };
    const a = normalizeTransaction(raw)!;
    expect(a.amount).toBe(2400);
    expect(a.external_key).toBe(normalizeTransaction(raw)!.external_key);
    expect(a.external_key.startsWith('h:')).toBe(true);
    expect(normalizeTransaction({ transaction_amount: { amount: 'x' } })).toBeNull();
  });
});

describe('pickBalance', () => {
  it('prefers the available balance', () => {
    expect(pickBalance([
      { balance_amount: { amount: '100.00' }, balance_type: 'CLBD' },
      { balance_amount: { amount: '120.50' }, balance_type: 'ITAV', last_change_date_time: '2026-11-28T10:00:00Z' },
    ])).toEqual({ amount: 120.5, type: 'ITAV', at: '2026-11-28T10:00:00Z' });
    expect(pickBalance([])).toBeNull();
  });
});

describe('matchPlanned', () => {
  const open = [
    planned('rent', 'Miete', -950, '2026-12-01'),
    planned('salary_monthly_2026_11_10', 'Gehalt', 2400, '2026-12-10', { generatedFrom: 'salary' }),
    planned('food', 'Billa', -60, '2026-12-03', { kind: 'schwankt' }),
    planned('b_budget_tx', 'Budget: Essen', -600, '2026-12-01', { isBudgetTransaction: true }),
  ];
  const tx = (amount: number, date: string, counterparty = '') => normalizeTransaction({
    transaction_amount: { amount: String(Math.abs(amount)) }, credit_debit_indicator: amount < 0 ? 'DBIT' : 'CRDT', booking_date: date,
    creditor: amount < 0 ? { name: counterparty } : undefined, debtor: amount > 0 ? { name: counterparty } : undefined,
  })!;

  it('matches fixed amounts within a few days and recurring occurrences', () => {
    expect(matchPlanned(tx(-950, '2026-12-02'), open, new Set())?.id).toBe('rent');
    expect(matchPlanned(tx(2400, '2026-12-09', 'Arbeitgeber'), open, new Set())?.id).toBe('salary_monthly_2026_11_10');
  });

  it('tolerates variable costs, never matches budgets, the wrong direction or taken items', () => {
    expect(matchPlanned(tx(-67.4, '2026-12-04', 'BILLA AG'), open, new Set())?.id).toBe('food');
    expect(matchPlanned(tx(-600, '2026-12-01'), open, new Set())).toBeNull();
    expect(matchPlanned(tx(950, '2026-12-01'), open, new Set())).toBeNull();
    expect(matchPlanned(tx(-950, '2026-12-01'), open, new Set(['rent']))).toBeNull();
    expect(matchPlanned(tx(-950, '2026-12-20'), open, new Set())).toBeNull();
  });

  it('suggests a booking from an unknown transaction', () => {
    expect(suggestBooking(tx(-12.99, '2026-12-05', 'Spotify'))).toEqual({ title: 'Spotify', type: 'expense', amount: 12.99, date: '2026-12-05' });
  });
});

import { classify, learnPattern, matchRecurring, resolveBudget } from './bank';

describe('classify', () => {
  const tx = (counterparty: string, amount: number, remittance: string | null = null) =>
    ({ external_key: 'k', booking_date: '2026-12-03', amount, currency: 'EUR', counterparty, remittance, status: 'BOOK' });
  const planned = [
    { id: 'p1', title: 'Internet Starlink', amount: -35, category: 'Klickwerk', date: '2026-12-11', type: 'expense', currency: 'EUR', status: 'pending', recurrence: 'monthly', ring: 'firma' },
  ] as never[];
  const ctx = { rules: [], planned };

  it('erkennt Supermärkte als Lebensmittel-Budget', () => {
    expect(classify(tx('Hofer Dankt', -42.1), ctx)).toMatchObject({ kind: 'budget', budgetName: 'lebensmittel' });
    expect(classify(tx('Nah_Frisch', -3.2), ctx)).toMatchObject({ kind: 'budget', budgetName: 'lebensmittel' });
  });
  it('Trafik geht an das Zigaretten-Budget von Alex', () => {
    expect(classify(tx('Trafik Mülleitner', -6.3), ctx)).toMatchObject({ budgetName: 'zigaretten', personName: 'Alex' });
  });
  it('eigene Umbuchungen sind keine Ausgaben', () => {
    expect(classify(tx('Hendrikje Wagner', -150, 'Gesendet mit N26'), ctx)?.kind).toBe('transfer');
    expect(classify(tx('', -5, 'To Tagesgeld'), ctx)?.kind).toBe('transfer');
  });
  it('erkennt Fixkosten über den geplanten Posten', () => {
    expect(classify(tx('STARLINK INTERNET', -35), ctx)).toMatchObject({ kind: 'plan', transactionId: 'p1' });
    expect(matchRecurring(tx('STARLINK INTERNET', -80), planned)).toBeNull();
    const more = [
      { id: 'svs', title: 'SVS', amount: -270, category: 'Klickwerk', date: '2027-02-28', type: 'expense', currency: 'EUR', status: 'pending', recurrence: 'quarterly' },
      { id: 'evn', title: 'Strom EVN', amount: -150, category: 'Haus', date: '2026-12-25', type: 'expense', currency: 'EUR', status: 'pending', recurrence: 'monthly' },
    ] as never[];
    expect(matchRecurring(tx('Sozialversicherungsanstalt der Selbstandigen', -270), more)?.id).toBe('svs');
    expect(matchRecurring(tx('EVN Energievertrieb GmbH & Co KG', -175.06), more)?.id).toBe('evn');
  });
  it('ElevenLabs-Auszahlungen sind Klickwerk-Umsatz', () => {
    expect(classify(tx('Eleven Labs Inc.', 420, 'ELEVENLABS 3 LAUREN'), ctx)).toMatchObject({ kind: 'income', category: 'Voice Lauren', project: 'ElevenLabs Voices' });
    expect(classify(tx('Apple Inc', 129, 'PURP:DEVELOPER PROCEEDS'), ctx)).toMatchObject({ project: 'HypeRate' });
  });
  it('gelernte Regeln haben Vorrang', () => {
    const rules = [{ pattern: 'psa oenb', kind_of: 'expense' as const, category: 'Gebühren', ring: 'muss' as const }];
    expect(classify(tx('PSA OeNB', -60), { rules, planned })).toMatchObject({ kind: 'expense', category: 'Bankgebühren', by: 'gelernt' });
  });
  it('unbekannt bleibt offen', () => {
    expect(classify(tx('Irgendwer GmbH', -12), ctx)).toBeNull();
  });
  it('Hilfsfunktionen', () => {
    expect(resolveBudget('tanken', [{ id: 'b1', name: 'Tanken' }])).toBe('b1');
    expect(learnPattern({ counterparty: 'Spar Dankt 4678', remittance: null })).toBe('spar dankt');
  });
});
