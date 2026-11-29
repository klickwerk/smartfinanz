import { describe, expect, it } from 'vitest';
import { classifyForYear, historyKey, parseStatementCsv } from './history.ts';

const t = (counterparty: string, amount: number, remittance: string | null = null) => ({ counterparty, amount, remittance, date: '2026-08-04' });

describe('classifyForYear', () => {
  it('Umbuchungen zählen nicht', () => {
    expect(classifyForYear(t('Hendrikje Wagner', -150, 'Gesendet mit N26')).group).toBe('transfer');
    expect(classifyForYear(t('An EUR Tagesgeld', -1.11)).group).toBe('transfer');
    expect(classifyForYear(t('Um EUR Advoneo von EUR einzustecken', 250)).group).toBe('transfer');
    expect(classifyForYear(t('To EUR Pro', -10)).group).toBe('transfer');
    expect(classifyForYear(t('PROCON-EXPERTS GMBH', 6500))).toMatchObject({ group: 'einnahme', area: 'firma', project: 'Kundenprojekte' });
  });
  it('Einnahmen nach Quelle', () => {
    expect(classifyForYear(t('FA Österreich - Niederösterreich', 280.5, 'Familienbeihilfe 09/26'))).toMatchObject({ group: 'einnahme', category: 'Familienbeihilfe' });
    expect(classifyForYear(t('Eleven Labs Inc.', 420, 'ELEVENLABS 3 LAUREN'))).toMatchObject({ area: 'firma', project: 'ElevenLabs Voices' });
    expect(classifyForYear(t('Apple Inc', 129, 'PURP:DEVELOPER PROCEEDS'))).toMatchObject({ project: 'HypeRate' });
    expect(classifyForYear(t('Schaumstoff Muller GmbH', 1629, 'Gehalt 09/2026')).category).toBe('Gehalt Schaumstoff Müller');
  });
  it('Ausgaben', () => {
    expect(classifyForYear(t('Hofer', -21.63)).category).toBe('Lebensmittel & Drogerie');
    expect(classifyForYear(t('Proceed Collection Services GmbH', -27.04)).category).toBe('Schulden & Raten');
    expect(classifyForYear(t('Sozialversicherungsanstalt der Selbstandigen', -270))).toMatchObject({ category: 'Firma: SVS', area: 'firma' });
    expect(classifyForYear(t('Irgendwer', -5)).category).toBe('Sonstiges');
  });
});

describe('parseStatementCsv', () => {
  it('liest das MoneyMoney-Format', () => {
    const rows = parseStatementCsv('Datum;Wertstellung;Kategorie;Name;Verwendungszweck;Konto;Bank;Betrag;Währung\n28.11.2026;28.11.2026;;BILLA DANKT;Umsatzart: Autorisierung;;;-1.085,42;EUR\n04.08.2026;;;"A; B";x;N26;;12,50;EUR\n');
    expect(rows).toEqual([
      { date: '2026-11-28', amount: -1085.42, counterparty: 'BILLA DANKT', remittance: null, account: null },
      { date: '2026-08-04', amount: 12.5, counterparty: 'A; B', remittance: 'x', account: 'N26' },
    ]);
  });
  it('IBAN in der Spalte Konto ist das Gegenüber, nicht das eigene Konto', () => {
    const rows = parseStatementCsv('Datum;Name;Verwendungszweck;Konto;Betrag\n01.07.2026;Hetzner;Rechnung;DE91100110012627219411;-41,12\n02.07.2026;X;y;6682f21c-aa94-e268-08c0-00e1f2c0ac7c;-1,00\n');
    expect(rows.map((r) => r.account)).toEqual([null, null]);
  });
  it('Schlüssel unterscheidet gleiche Buchungen am selben Tag', () => {
    const r = { account: 'N26', date: '2026-08-03', amount: -4.4, counterparty: 'McDonalds', remittance: null };
    expect(historyKey(r, 0)).not.toBe(historyKey(r, 1));
  });
});
