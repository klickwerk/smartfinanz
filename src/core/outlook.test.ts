import { describe, expect, it } from 'vitest';
import { earlyWarnings, monthOutlook, yearOutlook, type BankRow } from './outlook.ts';
import { expandAll } from './model.ts';
import type { Budget, Transaction } from './types.ts';

const tx = (p: Partial<Transaction>): Transaction => ({ id: p.title!, title: 'x', amount: -10, type: 'expense', date: '2026-11-05', recurrence: 'none', ring: 'muss', category: 'Sonstiges', status: 'pending', currency: 'EUR', ...p } as Transaction);
const bank = (p: Partial<BankRow>): BankRow => ({ id: Math.random().toString(), date: '2026-11-05', amount: -10, matchedId: null, counterparty: null, remittance: null, kindOf: 'expense', category: null, ring: null, project: null, budgetId: null, ...p });
const today = new Date(2026, 10, 20);

describe('Forecast', () => {
  it('Monat: Bank für Vergangenes, Plan für Künftiges, Vorschlag für Fälliges', () => {
    const ts = [
      tx({ title: 'Strom EVN', amount: -150, date: '2026-11-05', category: 'Strom & Heizen' }),
      tx({ title: 'Holz', amount: -680, date: '2026-11-28', category: 'Strom & Heizen' }),
      tx({ title: 'Nachmittagsbetreuung', amount: -200, date: '2026-11-27', category: 'Kinder' }),
      tx({ title: 'Hetzner', amount: -41, date: '2026-11-25', ring: 'firma', category: 'Software & SaaS' }),
      tx({ title: 'Gehalt', amount: 1629, type: 'income', date: '2026-11-23', ring: null }),
    ];
    const o = monthOutlook({ key: '2026-11', today, transactions: ts, isDone: () => false, budgets: [], budgetSpent: 0,
      bank: [bank({ amount: -155, counterparty: 'EVN Energievertrieb', date: '2026-11-06', category: 'Strom & Heizen' }), bank({ amount: 500, kindOf: 'income' })] });
    expect(o.mode).toBe('laufend');
    expect(o.tiles.haus).toBe(155 + 150 + 680); // Bank 155 + offener Strom (nicht bestätigt) + Holz
    expect(o.tiles.familie).toBe(200);
    expect(o.tiles.firma).toBe(41);
    expect(o.income).toBe(500 + 1629);
    const strom = o.entries.find((e) => e.item.title === 'Strom EVN')!;
    expect(strom.status).toBe('faellig');
    expect(strom.suggestion?.counterparty).toContain('EVN');
  });

  it('Jahr: Ergebnis sicher vs. mit Upside, teurer Monat und Vorwarnung', () => {
    const base = [
      tx({ title: 'Gehalt', amount: 1600, type: 'income', ring: null, date: '2026-11-25', recurrence: 'monthly', certainty: 'sicher' }),
      tx({ title: 'ElevenLabs', amount: 400, type: 'income', ring: null, date: '2026-11-26', recurrence: 'monthly', certainty: 'wahrscheinlich' }),
      tx({ title: 'Fixkosten', amount: -1500, date: '2026-11-28', recurrence: 'monthly' }),
      tx({ title: 'Versicherung', amount: -900, date: '2027-03-01', recurrence: 'yearly' }),
    ];
    const all = expandAll(base, [] as Budget[], today);
    const y = yearOutlook({ today, transactions: all, isDone: () => false, budgets: [], konto: 1000 });
    expect(y[0].resultSure).toBe(100);
    expect(y[0].resultAll).toBe(500);
    const mar = y.find((m) => m.key === '2027-03')!;
    expect(mar.resultSure).toBe(-800);
    expect(mar.expensive).toBe(true);
    const w = earlyWarnings(y, today);
    expect(w[0].key).toBe('2027-03');
    expect(w[0].rate).toBe(200); // 800 € in 4 Monaten
  });
});
