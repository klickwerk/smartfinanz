import { useEffect, useState } from 'react';
import type { OAuthAuthorizationDetails } from '@supabase/supabase-js';
import { supabase } from '../lib/supabaseClient';
import { useAuth } from '../context/AuthContext';
import { Backdrop } from '../ui/Farbwelt';
import { Card, PrimaryButton } from '../ui/Glass';
import { IconCheck, IconSparkle } from '../ui/icons';

/** Was eine verbundene KI mit smartfinanz darf – so steht es auch im MCP-Server. */
const CAN = [
  'Deinen Überblick lesen: Frei bis zum Gehalt, Ringe, Monatsplan, Ziele',
  '„Was, wenn …?“-Szenarien mit euren Zahlen durchrechnen',
  'Buchungen anlegen und abhaken – nach deiner Bestätigung im Chat',
  'Kontostand, Notgroschen und Steuer-Topf aktualisieren',
];

/**
 * Zustimmungsseite für OAuth (Supabase Auth leitet hierher um: /oauth/consent?authorization_id=…).
 * Die Anmeldung selbst erledigt die App davor (AuthForm), danach landet man wieder hier.
 */
export const Consent = () => {
  const { user, signOut } = useAuth();
  const authorizationId = new URLSearchParams(window.location.search).get('authorization_id');
  const [details, setDetails] = useState<OAuthAuthorizationDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!authorizationId) {
      setError('Der Link ist unvollständig. Starte die Verbindung bitte noch einmal in Claude.');
      return;
    }
    supabase.auth.oauth.getAuthorizationDetails(authorizationId).then(({ data, error }) => {
      if (error || !data) {
        setError('Diese Anfrage ist abgelaufen oder ungültig. Starte die Verbindung bitte noch einmal in Claude.');
        return;
      }
      // Schon früher zugestimmt: direkt zurück zum Client
      if (!('client' in data)) {
        const redirect = (data as { redirect_url?: string }).redirect_url;
        if (redirect) window.location.href = redirect;
        else setError('Diese Anfrage ist abgelaufen oder ungültig. Starte die Verbindung bitte noch einmal in Claude.');
        return;
      }
      setDetails(data as OAuthAuthorizationDetails);
    });
  }, [authorizationId]);

  const decide = async (approve: boolean) => {
    if (!authorizationId) return;
    setBusy(true);
    const { data, error } = approve
      ? await supabase.auth.oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true })
      : await supabase.auth.oauth.denyAuthorization(authorizationId, { skipBrowserRedirect: true });
    if (error || !data?.redirect_url) {
      setBusy(false);
      setError('Das hat nicht geklappt. Bitte versuch es in Claude noch einmal.');
      return;
    }
    window.location.href = data.redirect_url;
  };

  const clientName = details?.client?.name || 'Eine App';

  return (
    <div className="min-h-screen flex items-center justify-center p-4 text-ink">
      <Backdrop />
      <Card className="relative z-10 w-full max-w-[440px] rounded-[28px] p-7 flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <span className="w-12 h-12 rounded-full bg-white text-black flex items-center justify-center text-lg font-extrabold tracking-[-.04em]">sf</span>
          <span className="text-ink-muted">⇄</span>
          <span className="w-12 h-12 rounded-full bg-[rgba(191,90,242,.18)] text-[#D7A8FF] flex items-center justify-center">
            {details?.client?.logo_uri ? <img src={details.client.logo_uri} alt="" className="w-8 h-8 rounded-full" /> : <IconSparkle size={22} />}
          </span>
        </div>

        {error ? (
          <>
            <h1 className="text-[24px] font-extrabold tracking-[-.02em]">Verbindung nicht möglich</h1>
            <p className="text-ink-soft">{error}</p>
          </>
        ) : !details ? (
          <p className="text-ink-muted" role="status">Lade die Anfrage …</p>
        ) : (
          <>
            <div>
              <h1 className="text-[24px] font-extrabold tracking-[-.02em] leading-tight">{clientName} möchte auf smartfinanz zugreifen</h1>
              <p className="text-sm text-ink-muted mt-1">als {user?.email}</p>
            </div>
            <ul className="flex flex-col gap-2.5">
              {CAN.map((c) => (
                <li key={c} className="flex gap-2.5 text-[15px] text-ink-soft leading-snug">
                  <span className="text-plus mt-0.5"><IconCheck size={14} /></span>{c}
                </li>
              ))}
            </ul>
            <p className="text-[13px] text-ink-muted leading-relaxed">
              Die KI sieht nur, was du auch in der App siehst. Du kannst den Zugriff jederzeit im Profil unter „Verbundene Apps“ wieder entziehen.
            </p>
            <div className="flex flex-col gap-2">
              <PrimaryButton type="button" disabled={busy} onClick={() => decide(true)}>Zugriff erlauben</PrimaryButton>
              <button type="button" disabled={busy} onClick={() => decide(false)} className="min-h-[46px] rounded-2xl glass-inset font-semibold">Ablehnen</button>
            </div>
            <button type="button" onClick={() => signOut()} className="text-link text-sm self-center min-h-[40px]">Nicht du? Anders anmelden</button>
          </>
        )}
      </Card>
    </div>
  );
};
