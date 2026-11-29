/** Dubletten-Check: gleicher Titel (ähnlich), Betrag ± 5 %, ähnliches Datum oder gleicher Rhythmus. */
import type { Transaction } from './types.ts';

const key = (title: string) => title.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-zäöüß ]/g, ' ').split(/\s+/).filter((w) => w.length >= 4).slice(0, 2).join(' ');

export function findDuplicates(base: Transaction[]): [Transaction, Transaction][] {
  const list = base.filter((t) => !t.generatedFrom && !t.isBudgetTransaction && t.date);
  const out: [Transaction, Transaction][] = [];
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.type !== b.type || !key(a.title) || key(a.title) !== key(b.title)) continue;
      if ((a.title.match(/\d+/g) || []).join() !== (b.title.match(/\d+/g) || []).join()) continue; // "1. Lieferung" ≠ "2. Lieferung"
      const x = Math.abs(a.amount), y = Math.abs(b.amount);
      if (Math.abs(x - y) / Math.max(1, Math.max(x, y)) > 0.05) continue;
      const sameRhythm = (a.recurrence || 'none') === (b.recurrence || 'none') && a.recurrence !== 'none';
      const close = Math.abs(Date.parse(a.date) - Date.parse(b.date)) / 86400000 <= 45;
      if (sameRhythm || close) out.push([a, b]);
    }
  }
  return out;
}
