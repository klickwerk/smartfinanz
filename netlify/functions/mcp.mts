// Netlify Function: smartfinanz MCP-Server unter https://financebaby.netlify.app/mcp
// plus die OAuth-Metadaten unter /.well-known/… (Anmeldung läuft über Supabase Auth).
import { createClient } from '@supabase/supabase-js';
import { createMcpHandler } from '../../src/mcp/server.ts';

// Öffentliche Werte (dieselben wie im Browser); Daten schützt die RLS in der Datenbank.
const SUPABASE_URL = 'https://mnleoicmyvyjmhuoxthi.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable__1Mr1h0xgFmvOQrfbmXz2g_j5XrokNC';

const handler = createMcpHandler({
  supabaseUrl: SUPABASE_URL,
  anonKey: SUPABASE_PUBLISHABLE_KEY,
  publicMcpUrl: process.env.PUBLIC_MCP_URL || 'https://financebaby.netlify.app/mcp',
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  createClient: createClient as any,
});

export default (req: Request) => handler(req);

export const config = {
  path: [
    '/mcp',
    '/.well-known/oauth-protected-resource',
    '/.well-known/oauth-protected-resource/*',
    '/.well-known/oauth-authorization-server',
    '/.well-known/oauth-authorization-server/*',
  ],
};
