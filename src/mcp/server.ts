// Financebaby MCP-Server (Streamable HTTP, zustandslos) – läuft als Netlify Function unter /mcp.
//
// Anmeldung: OAuth 2.1 über Supabase Auth (Authorization Server). Jede Anfrage trägt das
// Access Token der Nutzerin; alle Datenbankzugriffe laufen damit unter RLS – Claude sieht
// nur, was diese Person auch in der App sieht. Gerechnet wird mit demselben Kern wie in der App.
// Laufzeit-neutral: Supabase-Client und Konfiguration werden hineingereicht (createMcpHandler).
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Ring, Transaction } from '../core/types.ts';
import { expandAll, isDoneWith, rowToBudget, rowToTransaction, signedAmount } from '../core/model.ts';
import { autonomy, freeUntilPayday, monthKey, monthSummary, ringSummary, upcoming, type ForecastInput } from '../core/forecast.ts';
import { runScenario, type ScenarioChange } from '../core/scenario.ts';
import { afterSpending, spielraum } from '../core/spielraum.ts';
import { learnPattern } from '../core/bank.ts';
import { CATEGORIES, canonicalCategory } from '../core/categories.ts';

const CAT_HINT = `Feste Liste, bitte genau so: ${CATEGORIES.map((c) => c.name).join(', ')}. Für wen (Finn, Tristan, Loki …) gehört ins Feld person, nicht in die Kategorie.`;

const SUPPORTED_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS, DELETE',
  'Access-Control-Allow-Headers': 'authorization, content-type, mcp-protocol-version, mcp-session-id, accept',
  'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id',
};

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra } });

// ---------- Formatierung (wie in der App) ----------
const eur0 = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const euro = (v: number) => `${eur0.format(Math.round(Math.abs(v)))} €`;
const signed = (v: number) => `${v < 0 ? '−' : '+'}${euro(v)}`;
const RING_LABEL: Record<Ring, string> = { muss: 'Muss', kann: 'Kann', firma: 'Firma' };
const viennaToday = () => {
  const [y, m, d] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Vienna' }).format(new Date()).split('-').map(Number);
  return new Date(y, m - 1, d);
};
const isMonth = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}$/.test(s);
const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

// ---------- Daten laden (unter RLS der angemeldeten Person) ----------
interface Snapshot {
  input: ForecastInput;
  base: Transaction[];
  projects: Record<string, unknown>[];
  familyId: string | null;
  familyName: string | null;
  accountsByKind: Record<string, { id: string; balance: number }[]>;
}

async function load(db: SupabaseClient, userId: string): Promise<Snapshot> {
  const first = viennaToday();
  const monthStart = `${monthKey(first)}-01`;
  const [tx, budgets, accounts, completions, projects, memberships, bankSpent] = await Promise.all([
    db.from('transactions').select('*'),
    db.from('budgets').select('*'),
    db.from('accounts').select('id, kind, balance'),
    db.from('occurrence_completions').select('occurrence_id'),
    db.from('projects').select('id, title, target_amount, current_amount, due_date, status'),
    db.from('family_members').select('family_id, families(name)').eq('user_id', userId).limit(1),
    db.from('bank_transactions').select('budget_id, amount').not('budget_id', 'is', null).gte('booking_date', monthStart),
  ]);
  for (const r of [tx, budgets, accounts, completions, projects]) if (r.error) throw new Error(r.error.message);

  const today = viennaToday();
  const base = (tx.data || []).map(rowToTransaction);
  // Budgets: Verbrauch im laufenden Monat aus der Bank
  const spentByBudget = new Map<string, number>();
  for (const b of (bankSpent.data || []) as { budget_id: string; amount: number }[]) spentByBudget.set(b.budget_id, (spentByBudget.get(b.budget_id) || 0) - Number(b.amount));
  const budgetList = (budgets.data || []).map(rowToBudget).map((b) => (spentByBudget.has(b.id) ? { ...b, spentAmount: Math.max(0, spentByBudget.get(b.id)!) } : b));
  const accountsByKind: Snapshot['accountsByKind'] = {};
  for (const a of accounts.data || []) (accountsByKind[a.kind] ||= []).push({ id: a.id, balance: Number(a.balance) || 0 });
  const sum = (k: string) => (accountsByKind[k] || []).reduce((s, a) => s + a.balance, 0);
  const done = isDoneWith(new Set((completions.data || []).map((c: { occurrence_id: string }) => c.occurrence_id)));
  const membership = memberships.data?.[0] as { family_id: string; families?: { name?: string } } | undefined;

  return {
    base,
    projects: projects.data || [],
    familyId: membership?.family_id ?? null,
    familyName: membership?.families?.name ?? null,
    accountsByKind,
    input: {
      transactions: expandAll(base, budgetList, today),
      budgets: budgetList,
      isDone: done,
      today,
      balances: { konto: accountsByKind.konto ? sum('konto') : null, notgroschen: sum('notgroschen'), steuer: sum('steuer') },
    },
  };
}

// ---------- Werkzeuge ----------
type ToolResult = { text: string; data?: unknown; isError?: boolean };
type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: Record<string, boolean>;
  run: (args: Record<string, unknown>, ctx: { db: SupabaseClient; userId: string }) => Promise<ToolResult>;
};

const monthArg = { type: 'string', pattern: '^\\d{4}-\\d{2}$', description: 'Monat als JJJJ-MM, Standard: aktueller Monat' };
const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const write = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

const itemLine = (i: ReturnType<typeof upcoming>[number]) =>
  `${i.date} · ${i.title} · ${i.type === 'income' ? '+' : '−'}${euro(i.amount)}${i.ring ? ` · ${RING_LABEL[i.ring]}` : ''}${i.done ? ' · erledigt' : ''}${i.canWait ? ' · kann warten' : ''} · id ${i.id}`;

const tools: Tool[] = [
  {
    name: 'ueberblick',
    title: 'Heute: Überblick',
    description: 'Was ist frei bis zum Gehalt, wie voll sind die Ringe (Muss, Kann, Firma) diesen Monat, was kommt als Nächstes, wie viele Monate Autonomie. Erster Aufruf für jede Frage zur finanziellen Lage.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: readOnly,
    run: async (_a, { db, userId }) => {
      const s = await load(db, userId);
      const free = freeUntilPayday(s.input);
      const rings = ringSummary(s.input, monthKey(s.input.today));
      const next = upcoming(s.input, 8);
      const a = autonomy(s.input);
      const lines = [
        `Haushalt: ${s.familyName || 'eigener'} · Stand ${s.input.today.toLocaleDateString('de-AT')}`,
        free.free === null
          ? 'Frei bis zum Gehalt: unbekannt – es ist kein Kontostand eingetragen (Werkzeug kontostand_setzen).'
          : `Frei bis zum Gehalt${free.payday ? ` (${free.payday.title}, ${free.payday.date})` : ''}: ${free.free < 0 ? '−' : ''}${euro(free.free)} · ≈ ${euro(free.perDay || 0)} pro Tag · ${free.daysLeft} Tage`,
        'Ringe diesen Monat (bezahlt von geplant):',
        ...rings.map((r) => `  ${RING_LABEL[r.ring]}: ${euro(r.paid)} von ${euro(r.planned)}`),
        `Autonomie: ${a.months === null ? 'unbekannt' : `${a.months.toLocaleString('de-AT', { maximumFractionDigits: 1 })} Monate`} (Rücklage ${euro(a.reserves)}, Muss ${euro(a.mussPerMonth)}/Monat)`,
        'Als Nächstes (offen):',
        ...(next.length ? next.map((i) => `  ${itemLine(i)}`) : ['  nichts offen']),
      ];
      return { text: lines.join('\n'), data: { free, rings: rings.map(({ groups: _g, ...r }) => r), autonomy: a, next: next.map(({ source: _s, ...i }) => i) } };
    },
  },
  {
    name: 'monatsplan',
    title: 'Monatsplan',
    description: 'Alle Posten eines Monats mit Rein, Raus und Übrig, inklusive Wiederholungen und Budgets. Liefert die ids zum Abhaken.',
    inputSchema: { type: 'object', properties: { monat: monthArg }, additionalProperties: false },
    annotations: readOnly,
    run: async (args, { db, userId }) => {
      const s = await load(db, userId);
      const key = isMonth(args.monat) ? args.monat : monthKey(s.input.today);
      const m = monthSummary(s.input, key);
      return {
        text: [`${key}: Rein ${euro(m.income)} · Raus ${euro(m.expense)} · Übrig ${signed(m.rest)}`, ...m.items.map((i) => `  ${itemLine(i)}`)].join('\n'),
        data: { ...m, items: m.items.map(({ source: _s, ...i }) => i) },
      };
    },
  },
  {
    name: 'ringe',
    title: 'Ringe',
    description: 'Muss, Kann und Firma eines Monats: geplant, bezahlt und die größten Posten je Ring.',
    inputSchema: { type: 'object', properties: { monat: monthArg }, additionalProperties: false },
    annotations: readOnly,
    run: async (args, { db, userId }) => {
      const s = await load(db, userId);
      const key = isMonth(args.monat) ? args.monat : monthKey(s.input.today);
      const rings = ringSummary(s.input, key);
      const text = rings
        .map((r) => [`${RING_LABEL[r.ring]}: ${euro(r.paid)} bezahlt von ${euro(r.planned)}`, ...r.groups.map((g) => `  ${g.label} (${g.kind}): ${euro(g.planned)}`)].join('\n'))
        .join('\n');
      return { text: `${key}\n${text}`, data: rings };
    },
  },
  {
    name: 'ziele',
    title: 'Ziele',
    description: 'Finanzielle Autonomie, SVS- & Steuer-Topf und Sparziele mit Fortschritt.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: readOnly,
    run: async (_a, { db, userId }) => {
      const s = await load(db, userId);
      const a = autonomy(s.input);
      const goals = s.projects.map((p) => `  ${p.title}: ${euro(Number(p.current_amount) || 0)} von ${euro(Number(p.target_amount) || 0)} bis ${p.due_date} (${p.status})`);
      return {
        text: [
          `Autonomie: ${a.months === null ? 'unbekannt' : `${a.months.toLocaleString('de-AT', { maximumFractionDigits: 1 })} Monate`} · Ziel 6 Monate = ${euro(a.mussPerMonth * 6)} Rücklage (jetzt ${euro(a.reserves)})`,
          `Steuer-Topf: ${euro(s.input.balances.steuer)} · SVS fällig Ende Februar, Mai, August, November`,
          'Sparziele:',
          ...(goals.length ? goals : ['  keine']),
        ].join('\n'),
        data: { autonomy: a, steuer: s.input.balances.steuer, projects: s.projects },
      };
    },
  },
  {
    name: 'szenario',
    title: 'Frag dein Geld: Szenario durchrechnen',
    description:
      'Stresstest „Was, wenn …?“. Übersetze die Frage in Änderungen und lass sie exakt durchrechnen (nicht selbst rechnen). ' +
      'Arten: einnahme_aendern {match, ab, neuerBetrag?} (Einnahme mit Titel/Kategorie fällt weg oder ändert sich), ' +
      'ring_kuerzen {ring: muss|kann|firma, ab, prozent} (100 = pausiert), neu_monatlich {titel, betrag, art: income|expense, ring?, ab}, ' +
      'einmalig {titel, betrag, art, monat}. Monate als JJJJ-MM, Beträge positiv in Euro. Vorher ueberblick oder monatsplan aufrufen, um Titel der Einnahmen zu kennen.',
    inputSchema: {
      type: 'object',
      properties: {
        frage: { type: 'string', description: 'Die Frage in Worten, z. B. „Was, wenn ElevenLabs wegbricht?“' },
        aenderungen: { type: 'array', minItems: 1, maxItems: 10, items: { type: 'object', properties: { type: { type: 'string', enum: ['einnahme_aendern', 'ring_kuerzen', 'neu_monatlich', 'einmalig'] } }, required: ['type'] } },
        monate: { type: 'integer', minimum: 1, maximum: 24, description: 'Wie viele Monate durchspielen (Standard 6)' },
      },
      required: ['aenderungen'],
      additionalProperties: false,
    },
    annotations: readOnly,
    run: async (args, { db, userId }) => {
      const changes = (Array.isArray(args.aenderungen) ? args.aenderungen : []) as ScenarioChange[];
      const problems = changes.flatMap((c, i) => {
        const ok =
          (c.type === 'einnahme_aendern' && typeof c.match === 'string' && isMonth(c.ab)) ||
          (c.type === 'ring_kuerzen' && ['muss', 'kann', 'firma'].includes(c.ring) && isMonth(c.ab) && typeof c.prozent === 'number') ||
          (c.type === 'neu_monatlich' && typeof c.titel === 'string' && typeof c.betrag === 'number' && ['income', 'expense'].includes(c.art) && isMonth(c.ab)) ||
          (c.type === 'einmalig' && typeof c.titel === 'string' && typeof c.betrag === 'number' && ['income', 'expense'].includes(c.art) && isMonth(c.monat));
        return ok ? [] : [`Änderung ${i + 1} ist unvollständig: ${JSON.stringify(c)}`];
      });
      if (problems.length) return { text: problems.join('\n'), isError: true };
      const s = await load(db, userId);
      const r = runScenario({
        transactions: s.input.transactions, changes, today: s.input.today, months: Number(args.monate) || 6,
        startBalance: s.input.balances.konto, reserves: s.input.balances.notgroschen,
      });
      const rows = r.months.map((m, i) => `  ${m.key}: Übrig ${signed(m.rest)} (ohne Änderung ${signed(r.baseline[i].rest)})${m.balance !== null ? ` · Konto ${m.balance < 0 ? '−' : ''}${euro(m.balance)}` : ''}`);
      return {
        text: [
          args.frage ? `Frage: ${args.frage}` : '',
          'Angenommen:', ...r.applied.map((a) => `  ${a}`),
          'Monat für Monat:', ...rows,
          r.endBalance === null ? 'Ohne Kontostand kein Verlauf des Kontos.' : `Konto am Ende: ${r.endBalance < 0 ? '−' : ''}${euro(r.endBalance)} (ohne Änderung ${euro(r.baselineEndBalance || 0)})`,
          r.firstShortMonth ? `Weniger Polster: Ab ${r.firstShortMonth} reicht das Konto nicht mehr.` : 'Das Konto bleibt im Plus.',
          r.autonomyMonths === null ? '' : `Autonomie mit Szenario: ${r.autonomyMonths.toLocaleString('de-AT', { maximumFractionDigits: 1 })} Monate`,
          'Hinweis: Schätzung aus euren Daten, keine Steuerberatung.',
        ].filter(Boolean).join('\n'),
        data: r,
      };
    },
  },
  {
    name: 'buchung_anlegen',
    title: 'Buchung anlegen',
    description: 'Neue Ausgabe oder Einnahme anlegen, z. B. aus einem Belegfoto. Vorher die erkannten Werte bestätigen lassen. Betrag positiv in Euro.',
    inputSchema: {
      type: 'object',
      properties: {
        titel: { type: 'string', minLength: 1, maxLength: 100 },
        betrag: { type: 'number', exclusiveMinimum: 0 },
        art: { type: 'string', enum: ['expense', 'income'] },
        datum: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
        ring: { type: 'string', enum: ['muss', 'kann', 'firma'], description: 'Nur für Ausgaben. Muss = zahlt ihr immer, Kann = verschiebbar, Firma = Kosten der Selbständigkeit' },
        kategorie: { type: 'string', description: CAT_HINT },
        wiederholung: { type: 'string', enum: ['none', 'monthly', 'quarterly', 'yearly'] },
        art_des_betrags: { type: 'string', enum: ['fix', 'schwankt'] },
        kann_warten_bis: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
        erledigt: { type: 'boolean', description: 'true, wenn schon bezahlt (z. B. Beleg)' },
        nur_fuer_mich: { type: 'boolean', description: 'true = persönlich, sonst für den Haushalt sichtbar' },
      },
      required: ['titel', 'betrag', 'art', 'datum'],
      additionalProperties: false,
    },
    annotations: write,
    run: async (args, { db, userId }) => {
      if (typeof args.titel !== 'string' || typeof args.betrag !== 'number' || !(args.betrag > 0) || !['expense', 'income'].includes(args.art as string) || !isDay(args.datum)) {
        return { text: 'Titel, positiver Betrag, Art (expense/income) und Datum (JJJJ-MM-TT) sind nötig.', isError: true };
      }
      const s = await load(db, userId);
      const type = args.art as 'expense' | 'income';
      const row = {
        title: args.titel.trim(), amount: signedAmount(args.betrag, type), type,
        category: canonicalCategory(typeof args.kategorie === 'string' ? args.kategorie : '', { group: type === 'income' ? 'einnahme' : 'ausgabe', area: args.ring === 'firma' ? 'firma' : 'privat' }),
        date: args.datum, currency: 'EUR', status: args.erledigt ? 'completed' : 'pending',
        completed_date: args.erledigt ? args.datum : null, tags: ['Claude'],
        recurrence: (args.wiederholung as string) || 'none', ring: type === 'income' ? null : (args.ring as string) || 'muss',
        kind: (args.art_des_betrags as string) || 'fix', flexible_until: isDay(args.kann_warten_bis) ? args.kann_warten_bis : null,
        assigned_to: userId, created_by: userId, family_id: args.nur_fuer_mich ? null : s.familyId,
      };
      const { data, error } = await db.from('transactions').insert(row).select('id').single();
      if (error) return { text: `Konnte nicht speichern: ${error.message}`, isError: true };
      return { text: `Angelegt: ${row.date} · ${row.title} · ${type === 'income' ? '+' : '−'}${euro(args.betrag)}${row.ring ? ` · ${RING_LABEL[row.ring as Ring]}` : ''} (id ${data.id})`, data };
    },
  },
  {
    name: 'erledigt_markieren',
    title: 'Abhaken',
    description: 'Einen Posten als erledigt (bezahlt/erhalten) markieren oder wieder öffnen. id aus monatsplan oder ueberblick; funktioniert auch für einzelne Termine von Wiederholungen.',
    inputSchema: { type: 'object', properties: { id: { type: 'string' }, erledigt: { type: 'boolean' } }, required: ['id', 'erledigt'], additionalProperties: false },
    annotations: { ...write, idempotentHint: true },
    run: async (args, { db, userId }) => {
      const id = String(args.id || '');
      const s = await load(db, userId);
      const item = s.input.transactions.find((t) => t.id === id);
      if (!item) return { text: `Keinen Posten mit id ${id} gefunden.`, isError: true };
      if (item.isBudgetTransaction) return { text: 'Budgets werden nicht abgehakt – trag Ausgaben im Budget in der App ein.', isError: true };
      const today = new Date().toISOString().slice(0, 10);
      if (item.generatedFrom) {
        const { error } = args.erledigt
          ? await db.from('occurrence_completions').upsert({ occurrence_id: id, source_id: item.generatedFrom, completed_date: today, family_id: item.familyId ?? null }, { onConflict: 'occurrence_id,created_by' })
          : await db.from('occurrence_completions').delete().eq('occurrence_id', id);
        if (error) return { text: `Fehler: ${error.message}`, isError: true };
      } else {
        const { error } = await db.from('transactions').update({ status: args.erledigt ? 'completed' : 'pending', completed_date: args.erledigt ? today : null }).eq('id', id);
        if (error) return { text: `Fehler: ${error.message}`, isError: true };
      }
      return { text: `${item.title} (${item.date}) ist ${args.erledigt ? 'erledigt' : 'wieder offen'}.` };
    },
  },
  {
    name: 'kontostand_setzen',
    title: 'Kontostand setzen',
    description: 'Aktuellen Stand von Konto, Polster (notgroschen) oder Steuer-Topf eintragen. Grundlage für „Frei bis zum Gehalt“ und Autonomie.',
    inputSchema: { type: 'object', properties: { art: { type: 'string', enum: ['konto', 'notgroschen', 'steuer', 'ruecklagen'] }, betrag: { type: 'number' } }, required: ['art', 'betrag'], additionalProperties: false },
    annotations: { ...write, idempotentHint: true },
    run: async (args, { db, userId }) => {
      const kind = String(args.art);
      if (!['konto', 'notgroschen', 'steuer', 'ruecklagen'].includes(kind) || typeof args.betrag !== 'number') return { text: 'art (konto, notgroschen, steuer, ruecklagen) und betrag sind nötig.', isError: true };
      const s = await load(db, userId);
      const existing = s.accountsByKind[kind]?.[0];
      const names: Record<string, string> = { konto: 'Konto', notgroschen: 'Polster', steuer: 'Steuer-Topf' };
      const { error } = existing
        ? await db.from('accounts').update({ balance: args.betrag }).eq('id', existing.id)
        : await db.from('accounts').insert({ name: names[kind], kind, balance: args.betrag, family_id: s.familyId });
      if (error) return { text: `Fehler: ${error.message}`, isError: true };
      return { text: `${names[kind]}: ${euro(args.betrag)} gespeichert.` };
    },
  },
  {
    name: 'spielraum',
    title: 'Frei & 12-Monats-Vorschau',
    description: 'Was können wir uns leisten? Kontostand 12 Monate vorwärts gerechnet mit allen offenen Posten (SVS, Versicherungen, Steuer-Rücklage …) und Budgets. „Frei“ ist der engste Stand: so viel kann heute ausgegeben werden, ohne ins Minus zu kommen. Mit betrag prüfst du eine Anschaffung.',
    inputSchema: { type: 'object', properties: { betrag: { type: 'number', description: 'geplante Ausgabe in Euro (optional)' } }, additionalProperties: false },
    annotations: readOnly,
    run: async (args, { db, userId }) => {
      const s = await load(db, userId);
      const r = spielraum(s.input);
      if (!r) return { text: 'Kein Kontostand bekannt (Bank verbinden oder kontostand_setzen).' };
      const lines = [
        `Kontostand heute: ${euro(r.start)}`,
        `Frei (engster Moment ${r.lowest.date}): ${r.free < 0 ? '−' : ''}${euro(r.free)}`,
        ...(typeof args.betrag === 'number' ? [`Nach ${euro(args.betrag)}: ${afterSpending(r, args.betrag) < 0 ? `wird eng, es fehlen ${euro(-afterSpending(r, args.betrag))}` : `geht, danach frei ${euro(afterSpending(r, args.betrag))}`}`] : []),
        'Monate (rein / raus / Stand Ende):',
        ...r.months.map((m) => `  ${m.key}: +${euro(m.income)} / −${euro(m.expense)} (davon Budgets ${euro(m.budgets)}) / ${m.end < 0 ? '−' : ''}${euro(m.end)}`),
      ];
      return { text: lines.join('\n'), data: r };
    },
  },
  {
    name: 'budgets',
    title: 'Budgets',
    description: 'Alle Budgets im laufenden Monat: geplant, tatsächlich ausgegeben (aus der Bank) und Rest.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: readOnly,
    run: async (_args, { db, userId }) => {
      const s = await load(db, userId);
      const list = s.input.budgets.filter((b) => b.isActive).map((b) => ({ id: b.id, name: b.name, geplant: b.budgetedAmount, ausgegeben: Math.abs(b.spentAmount || 0), rest: b.budgetedAmount - Math.abs(b.spentAmount || 0) }));
      return { text: list.map((b) => `  ${b.name}: ${euro(b.ausgegeben)} von ${euro(b.geplant)} · ${b.rest < 0 ? `${euro(-b.rest)} drüber` : `noch ${euro(b.rest)}`}`).join('\n') || 'Keine Budgets.', data: list };
    },
  },
  {
    name: 'bank_offen',
    title: 'Offene Bankumsätze',
    description: 'Bankumsätze, die die App nicht automatisch einordnen konnte. Mit bank_zuordnen einordnen; nachfragen, wenn unklar.',
    inputSchema: { type: 'object', properties: { anzahl: { type: 'number', description: 'max. Anzahl, Standard 40' } }, additionalProperties: false },
    annotations: readOnly,
    run: async (args, { db }) => {
      const [open, budgets, people] = await Promise.all([
        db.from('bank_transactions').select('id, booking_date, amount, counterparty, remittance').eq('review_state', 'new').order('booking_date', { ascending: false }).limit(Math.min(200, Number(args.anzahl) || 40)),
        db.from('budgets').select('name').eq('is_active', true),
        db.from('household_people').select('name'),
      ]);
      if (open.error) return { text: `Fehler: ${open.error.message}`, isError: true };
      const rows = open.data || [];
      return {
        text: [
          rows.length ? `${rows.length} offen:` : 'Alles zugeordnet.',
          ...rows.map((t) => `  [${t.id}] ${t.booking_date} · ${Number(t.amount) < 0 ? '−' : '+'}${euro(Number(t.amount))} · ${t.counterparty || '–'}${t.remittance ? ` · ${String(t.remittance).slice(0, 60)}` : ''}`),
          `Budgets: ${(budgets.data || []).map((b) => b.name).join(', ') || '–'}`,
          `Personen/Bereiche: ${(people.data || []).map((p) => p.name).join(', ') || '–'}`,
        ].join('\n'),
        data: { offen: rows },
      };
    },
  },
  {
    name: 'bank_zuordnen',
    title: 'Bankumsatz zuordnen',
    description: 'Einen Bankumsatz einordnen: art budget (mit budget = Name), ausgabe/einnahme (mit kategorie, ring, person), umbuchung (eigene Konten) oder ignorieren. merken=true legt eine Regel für künftige Umsätze desselben Empfängers an.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' }, art: { type: 'string', enum: ['budget', 'ausgabe', 'einnahme', 'umbuchung', 'ignorieren'] },
        budget: { type: 'string' }, kategorie: { type: 'string', description: CAT_HINT }, ring: { type: 'string', enum: ['muss', 'kann', 'firma'] },
        person: { type: 'string', description: 'Name aus Personen/Bereiche, z. B. Finn, Alex, Klickwerk' }, merken: { type: 'boolean' },
      },
      required: ['id', 'art'], additionalProperties: false,
    },
    annotations: write,
    run: async (args, { db, userId }) => {
      const { data: tx } = await db.from('bank_transactions').select('id, counterparty, remittance').eq('id', String(args.id)).maybeSingle();
      if (!tx) return { text: 'Umsatz nicht gefunden.', isError: true };
      if (args.art === 'ignorieren') {
        await db.from('bank_transactions').update({ review_state: 'ignored', classified_by: 'claude' }).eq('id', tx.id);
        return { text: 'Ignoriert.' };
      }
      const kind = ({ budget: 'budget', ausgabe: 'expense', einnahme: 'income', umbuchung: 'transfer' } as Record<string, string>)[String(args.art)];
      let budgetId: string | null = null;
      let ring = typeof args.ring === 'string' ? args.ring : null;
      let category = typeof args.kategorie === 'string' ? args.kategorie : null;
      if (kind === 'budget') {
        const { data: bs } = await db.from('budgets').select('id, name, ring').eq('is_active', true);
        const b = (bs || []).find((x) => x.name.toLowerCase().includes(String(args.budget || '').toLowerCase()) && String(args.budget || '').length >= 3);
        if (!b) return { text: `Budget „${args.budget}“ nicht gefunden. Vorhanden: ${(bs || []).map((x) => x.name).join(', ')}`, isError: true };
        budgetId = b.id; ring = b.ring; category = b.name;
      }
      if (kind === 'transfer') category = 'Umbuchung';
      else if (kind === 'expense' || kind === 'income') category = canonicalCategory(category, { group: kind === 'income' ? 'einnahme' : 'ausgabe', area: ring === 'firma' ? 'firma' : 'privat' });
      let personId: string | null = null;
      if (typeof args.person === 'string' && args.person) {
        const { data: ps } = await db.from('household_people').select('id, name');
        personId = (ps || []).find((p) => p.name.toLowerCase() === String(args.person).toLowerCase())?.id ?? null;
      }
      const { error } = await db.from('bank_transactions').update({ review_state: 'auto', kind_of: kind, budget_id: budgetId, category, ring, person_id: personId, classified_by: 'claude' }).eq('id', tx.id);
      if (error) return { text: `Fehler: ${error.message}`, isError: true };
      let learned = '';
      const pattern = learnPattern(tx);
      if (args.merken === true && pattern.length >= 3) {
        const s = await load(db, userId);
        await db.from('bank_rules').insert({ pattern, kind_of: kind, budget_id: budgetId, category, ring, person_id: personId, family_id: s.familyId });
        learned = ` Regel gemerkt: „${pattern}“.`;
      }
      return { text: `Zugeordnet: ${category || kind}.${learned}` };
    },
  },
  {
    name: 'zu_klaeren',
    title: 'Zu klären',
    description: 'Offene Geldfragen des Haushalts (Liste „Zu klären“ auf Heute). Punkte mit Status „beantwortet“ enthalten eine Antwort der Familie: diese bitte abarbeiten (z. B. Posten anlegen oder ändern) und danach mit zu_klaeren_erledigt abhaken.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: readOnly,
    run: async (_args, { db }) => {
      const { data, error } = await db.from('finance_todos').select('id, title, note, due_date, source, status, answer').in('status', ['open', 'answered']).order('due_date', { ascending: true, nullsFirst: false });
      if (error) return { text: `Fehler: ${error.message}`, isError: true };
      const rows = data || [];
      return {
        text: rows.length ? rows.map((t) => `  [${t.id}] ${t.status === 'answered' ? 'BEANTWORTET · ' : ''}${t.title}${t.due_date ? ` (bis ${t.due_date})` : ''}${t.note ? ` – ${t.note}` : ''}${t.answer ? `\n      Antwort: ${t.answer}` : ''}`).join('\n') : 'Nichts offen.',
        data: { todos: rows },
      };
    },
  },
  {
    name: 'zu_klaeren_anlegen',
    title: 'Zu klären: Punkt anlegen',
    description: 'Einen offenen Punkt auf die Liste „Zu klären“ setzen, z. B. „Vignette-Preis 2027 prüfen“. Optional mit Notiz und Datum.',
    inputSchema: { type: 'object', properties: { titel: { type: 'string' }, notiz: { type: 'string' }, bis: { type: 'string', description: 'YYYY-MM-DD' } }, required: ['titel'], additionalProperties: false },
    annotations: write,
    run: async (args, { db, userId }) => {
      const title = String(args.titel || '').trim();
      if (!title) return { text: 'titel ist nötig.', isError: true };
      const s = await load(db, userId);
      const { error } = await db.from('finance_todos').insert({
        title, note: typeof args.notiz === 'string' ? args.notiz : null, due_date: isDay(args.bis) ? args.bis : null, source: 'claude', family_id: s.familyId,
      });
      if (error) return { text: `Fehler: ${error.message}`, isError: true };
      return { text: `„${title}“ steht auf „Zu klären“.` };
    },
  },
  {
    name: 'zu_klaeren_erledigt',
    title: 'Zu klären: abhaken',
    description: 'Einen Punkt von „Zu klären“ als geklärt abhaken (id aus zu_klaeren).',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'], additionalProperties: false },
    annotations: { ...write, idempotentHint: true },
    run: async (args, { db }) => {
      const { data, error } = await db.from('finance_todos').update({ status: 'done', done_at: new Date().toISOString() }).eq('id', String(args.id)).select('title');
      if (error) return { text: `Fehler: ${error.message}`, isError: true };
      if (!data?.length) return { text: 'Punkt nicht gefunden.', isError: true };
      return { text: `„${data[0].title}“ ist geklärt.` };
    },
  },
];

const INSTRUCTIONS =
  'Financebaby ist das Finanz-Cockpit des Haushalts. Begriffe: Frei = was nach allen Fixterminen bis zum Gehalt übrig ist; ' +
  'Muss = zahlt ihr immer; Kann = schön, aber verschiebbar; Firma = Kosten der Selbständigkeit; Autonomie = Monate, die die Rücklagen den Muss-Ring tragen. ' +
  'Rechne nie selbst: nutze ueberblick, monatsplan, ringe, ziele, budgets, für „Können wir uns X leisten?“ spielraum und für „Was, wenn …?“ szenario. ' +
  'Offene Bankumsätze (bank_offen) ordnest du mit bank_zuordnen ein, bei Eindeutigem mit merken=true; Unklares setzt du auf zu_klaeren_anlegen. Beantwortete Punkte aus zu_klaeren arbeitest du ab. ' +
  'Ton: du-Form, kurz, keine Angstwörter („Achtung“, „Defizit“) – lieber „weniger Polster“. Vor dem Schreiben (buchung_anlegen) Werte bestätigen lassen.';

// ---------- JSON-RPC ----------
type RpcRequest = { jsonrpc: '2.0'; id?: string | number | null; method: string; params?: Record<string, unknown> };

async function handleRpc(msg: RpcRequest, ctx: { db: SupabaseClient; userId: string }) {
  const reply = (result: unknown) => ({ jsonrpc: '2.0', id: msg.id ?? null, result });
  const fail = (code: number, message: string) => ({ jsonrpc: '2.0', id: msg.id ?? null, error: { code, message } });
  switch (msg.method) {
    case 'initialize': {
      const asked = String(msg.params?.protocolVersion || '');
      return reply({
        protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'financebaby', title: 'Financebaby', version: '2.0.0' },
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: tools.map(({ run: _r, ...t }) => t) });
    case 'tools/call': {
      const tool = tools.find((t) => t.name === msg.params?.name);
      if (!tool) return fail(-32602, `Unbekanntes Werkzeug: ${msg.params?.name}`);
      try {
        const r = await tool.run((msg.params?.arguments as Record<string, unknown>) || {}, ctx);
        return reply({
          content: [{ type: 'text', text: r.text }],
          ...(r.data !== undefined && !r.isError ? { structuredContent: { result: r.data } } : {}),
          isError: !!r.isError,
        });
      } catch (e) {
        console.error('tool error', tool.name, (e as Error).message);
        return reply({ content: [{ type: 'text', text: `Fehler: ${(e as Error).message}` }], isError: true });
      }
    }
    default:
      return msg.id === undefined || msg.id === null ? null : fail(-32601, `Methode nicht unterstützt: ${msg.method}`);
  }
}

export interface McpConfig {
  supabaseUrl: string;
  anonKey: string;
  /** Öffentliche Adresse des MCP-Endpunkts, z. B. https://financebaby.netlify.app/mcp */
  publicMcpUrl: string;
  createClient: (url: string, key: string, options: Record<string, unknown>) => SupabaseClient;
  fetch?: typeof fetch;
}

/** Erzeugt den HTTP-Handler (Web-Standard Request → Response). */
export function createMcpHandler(cfg: McpConfig) {
  const origin = new URL(cfg.publicMcpUrl).origin;
  const issuer = `${cfg.supabaseUrl}/auth/v1`;
  const resourceMetadataUrl = `${origin}/.well-known/oauth-protected-resource${new URL(cfg.publicMcpUrl).pathname}`;
  const doFetch = cfg.fetch || fetch;

  const unauthorized = (description = 'Anmeldung nötig') =>
    json({ error: 'invalid_token', error_description: description }, 401, {
      'WWW-Authenticate': `Bearer realm="financebaby", resource_metadata="${resourceMetadataUrl}", error="invalid_token", error_description="${description}"`,
    });

  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const path = new URL(req.url).pathname;

    // RFC 9728: Metadaten der geschützten Ressource
    if (path.startsWith('/.well-known/oauth-protected-resource')) {
      return json({
        resource: cfg.publicMcpUrl,
        authorization_servers: [issuer],
        bearer_methods_supported: ['header'],
        scopes_supported: ['email'],
        resource_name: 'Financebaby',
        resource_documentation: `${origin}/#/profil`,
      });
    }
    // Für Clients, die den Authorization Server auf derselben Domain suchen
    if (path.startsWith('/.well-known/oauth-authorization-server') || path.startsWith('/.well-known/openid-configuration')) {
      const upstream = await doFetch(`${cfg.supabaseUrl}/.well-known/oauth-authorization-server/auth/v1`);
      return json(await upstream.json(), upstream.status);
    }

    if (req.method === 'GET' || req.method === 'DELETE') {
      return json({ error: 'Dieser Server antwortet nur auf POST (zustandsloses Streamable HTTP).' }, 405, { Allow: 'POST, OPTIONS' });
    }
    if (req.method !== 'POST') return json({ error: 'Methode nicht erlaubt' }, 405);

    const token = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return unauthorized();
    const db = cfg.createClient(cfg.supabaseUrl, cfg.anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: userError } = await db.auth.getUser(token);
    if (userError || !userData?.user) return unauthorized('Token ungültig oder abgelaufen');
    const ctx = { db, userId: userData.user.id };

    let body: RpcRequest | RpcRequest[];
    try {
      body = await req.json();
    } catch {
      return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Ungültiges JSON' } }, 400);
    }
    const messages = Array.isArray(body) ? body : [body];
    const replies = (await Promise.all(messages.map((m) => handleRpc(m, ctx)))).filter(Boolean);
    if (replies.length === 0) return new Response(null, { status: 202, headers: CORS });
    return json(Array.isArray(body) ? replies : replies[0]);
  };
}
