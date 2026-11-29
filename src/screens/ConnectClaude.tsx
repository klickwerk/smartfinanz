import { useEffect, useState } from 'react';
import type { OAuthGrant } from '@supabase/supabase-js';
import { supabase } from '../lib/supabaseClient';
import { Card, Divider, Row } from '../ui/Glass';
import { IconCheck, IconSparkle } from '../ui/icons';

export const MCP_URL = `${window.location.origin}/mcp`;

/** Profil-Abschnitt: Financebaby als Konnektor in Claude hinzufügen und verbundene Apps verwalten. */
export const ConnectClaude = () => {
  const [copied, setCopied] = useState(false);
  const [grants, setGrants] = useState<OAuthGrant[] | null>(null);

  const loadGrants = () =>
    supabase.auth.oauth.listGrants().then(({ data, error }) => setGrants(error ? [] : data || []));

  useEffect(() => {
    loadGrants();
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(MCP_URL);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* Zwischenablage nicht erlaubt – Adresse steht sichtbar da */
    }
  };

  const revoke = async (clientId: string) => {
    await supabase.auth.oauth.revokeGrant({ clientId });
    loadGrants();
  };

  return (
    <>
      <Card className="p-4 flex flex-col gap-3">
        <div className="flex gap-3 items-start">
          <span className="text-[#D7A8FF] mt-0.5"><IconSparkle size={18} /></span>
          <div className="text-[14px] text-ink-soft leading-relaxed">
            Verbinde Financebaby mit deiner Claude-App. Dann beantwortet Claude Fragen wie „Was, wenn ElevenLabs wegbricht?“ mit euren echten Zahlen – über dein Claude-Abo, ohne extra Guthaben.
          </div>
        </div>
        <ol className="text-[14px] text-ink-soft leading-relaxed list-decimal pl-5 flex flex-col gap-1">
          <li>In Claude: Einstellungen → Konnektoren → Eigenen Konnektor hinzufügen</li>
          <li>Name „Financebaby“, Adresse:</li>
        </ol>
        <div className="flex gap-2 items-center">
          <code className="flex-1 min-w-0 truncate glass-inset rounded-xl px-3 py-2.5 text-[14px]">{MCP_URL}</code>
          <button type="button" onClick={copy} className="min-h-[44px] px-4 rounded-xl bg-white/95 text-black font-bold text-sm flex items-center gap-1.5">
            {copied ? <><IconCheck size={14} />Kopiert</> : 'Kopieren'}
          </button>
        </div>
        <div className="text-[14px] text-ink-soft">3. Verbinden, hier anmelden, „Zugriff erlauben“ – fertig.</div>
      </Card>
      {grants && grants.length > 0 && (
        <Card className="overflow-hidden">
          <div className="px-4 pt-3 pb-1 text-[13px] font-semibold text-ink-muted">Verbundene Apps</div>
          {grants.map((g, i) => (
            <div key={g.client.id}>
              {i > 0 && <Divider />}
              <Row>
                <span className="flex-1 text-[15px]">{g.client.name || 'App'}
                  <span className="block text-[12px] text-ink-muted">seit {new Date(g.granted_at).toLocaleDateString('de-AT')}</span>
                </span>
                <button type="button" onClick={() => revoke(g.client.id)} className="text-[#FF6961] font-semibold text-sm min-h-[40px] px-2">Trennen</button>
              </Row>
            </div>
          ))}
        </Card>
      )}
    </>
  );
};
