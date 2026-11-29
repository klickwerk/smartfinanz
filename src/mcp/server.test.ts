import { describe, expect, it, vi } from 'vitest';
import { createMcpHandler } from './server.ts';

const U = 'user-1';
const rows: Record<string, unknown[]> = {
  transactions: [
    { id: 't1', title: 'Gehalt', amount: 2400, type: 'income', date: '2026-12-10', recurrence: 'monthly', created_by: U },
    { id: 't2', title: 'Miete', amount: -950, type: 'expense', date: '2026-12-01', recurrence: 'monthly', ring: 'muss', created_by: U },
  ],
  budgets: [], accounts: [{ id: 'a', kind: 'konto', balance: 1500 }], occurrence_completions: [], projects: [], family_members: [],
};
const inserts: unknown[] = [];

// Minimaler, verkettbarer Supabase-Fake
const fakeClient = () => ({
  auth: { getUser: vi.fn(async (token: string) => (token === 'good' ? { data: { user: { id: U } }, error: null } : { data: { user: null }, error: { message: 'bad' } })) },
  from: (table: string) => {
    const q: any = {
      select: () => q, eq: () => q, limit: () => q, single: () => q, update: () => q, delete: () => q, upsert: () => q,
      not: () => q, gte: () => q, in: () => q, order: () => q, maybeSingle: () => q,
      insert: (r: unknown) => { inserts.push(r); return { select: () => ({ single: async () => ({ data: { id: 'new' }, error: null }) }) }; },
      then: (res: any) => Promise.resolve({ data: rows[table] || [], error: null }).then(res),
    };
    return q;
  },
});

const handler = createMcpHandler({
  supabaseUrl: 'https://proj.supabase.co', anonKey: 'anon', publicMcpUrl: 'https://financebaby.netlify.app/mcp',
  createClient: () => fakeClient() as any,
});
const rpc = (body: unknown, token?: string) =>
  handler(new Request('https://financebaby.netlify.app/mcp', {
    method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body),
  }));

describe('MCP server', () => {
  it('answers 401 with resource metadata pointer when not signed in', async () => {
    const res = await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize' });
    expect(res.status).toBe(401);
    expect(res.headers.get('www-authenticate')).toContain('resource_metadata="https://financebaby.netlify.app/.well-known/oauth-protected-resource/mcp"');
    expect((await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize' }, 'bad')).status).toBe(401);
  });

  it('serves protected resource metadata pointing at Supabase Auth', async () => {
    const res = await handler(new Request('https://financebaby.netlify.app/.well-known/oauth-protected-resource/mcp'));
    const body = await res.json();
    expect(body).toMatchObject({ resource: 'https://financebaby.netlify.app/mcp', authorization_servers: ['https://proj.supabase.co/auth/v1'] });
  });

  it('initializes, lists tools and ignores notifications', async () => {
    const init = await (await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, 'good')).json();
    expect(init.result.protocolVersion).toBe('2025-06-18');
    expect(init.result.serverInfo.name).toBe('smartfinanz');
    const list = await (await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, 'good')).json();
    expect(list.result.tools.map((t: { name: string }) => t.name)).toEqual(
      ['ueberblick', 'monatsplan', 'ringe', 'ziele', 'szenario', 'buchung_anlegen', 'erledigt_markieren', 'kontostand_setzen', 'spielraum', 'budgets', 'bank_offen', 'bank_zuordnen', 'zu_klaeren', 'zu_klaeren_anlegen', 'zu_klaeren_erledigt'],
    );
    expect((await rpc({ jsonrpc: '2.0', method: 'notifications/initialized' }, 'good')).status).toBe(202);
  });

  it('answers "können wir uns das leisten?" with spielraum', async () => {
    const res = await rpc({ jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name: 'spielraum', arguments: { betrag: 300 } } }, 'good');
    const text = (await res.json()).result.content[0].text as string;
    expect(text).toContain('Kontostand heute: 1.500 €');
    expect(text).toMatch(/Nach 300 €: (geht|wird eng)/);
  });

  it('runs a scenario and creates a booking with signed amount and household', async () => {
    const sc = await (await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'szenario', arguments: { aenderungen: [{ type: 'einnahme_aendern', match: 'gehalt', ab: '2027-01' }], monate: 3 } } }, 'good')).json();
    expect(sc.result.isError).toBe(false);
    expect(sc.result.content[0].text).toContain('gehalt fällt ab 2027-01 weg');
    const bad = await (await rpc({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'szenario', arguments: { aenderungen: [{ type: 'ring_kuerzen' }] } } }, 'good')).json();
    expect(bad.result.isError).toBe(true);
    const add = await (await rpc({ jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'buchung_anlegen', arguments: { titel: 'Billa', betrag: 42.5, art: 'expense', datum: '2026-11-28', erledigt: true } } }, 'good')).json();
    expect(add.result.content[0].text).toContain('Billa');
    expect(inserts[inserts.length - 1]).toMatchObject({ amount: -42.5, ring: 'muss', status: 'completed', created_by: U });
  });
});
