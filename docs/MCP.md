# smartfinanz als MCP-Server (Claude-Konnektor)

**Adresse:** `https://financebaby.netlify.app/mcp` (Netlify Function `netlify/functions/mcp.mts`, Logik in `src/mcp/server.ts`).

## So funktioniert es
- **Anmeldung:** OAuth 2.1 über Supabase Auth (Authorization Server `https://mnleoicmyvyjmhuoxthi.supabase.co/auth/v1`).
  Claude registriert sich selbst (Dynamic Client Registration), die Nutzerin meldet sich in smartfinanz an und stimmt auf `/oauth/consent` zu.
- **Zugriff:** Jede Anfrage trägt das Access Token der Person; alle Abfragen laufen unter RLS. Claude sieht nur, was diese Person in der App sieht.
- **Rechnen:** Dieselben Funktionen wie die App (`src/core`: forecast, recurrence, scenario). Die KI übersetzt Fragen nur in Szenarien.
- **Metadaten:** `/.well-known/oauth-protected-resource/mcp` (RFC 9728) und Weiterleitung von `/.well-known/oauth-authorization-server`.

## Werkzeuge
| Name | Zweck | Schreibt? |
|---|---|---|
| `ueberblick` | Frei bis zum Gehalt, Ringe, Als Nächstes, Autonomie | nein |
| `monatsplan` | Posten eines Monats mit ids | nein |
| `ringe` | Muss/Kann/Firma geplant vs. bezahlt | nein |
| `ziele` | Autonomie, Steuer-Topf, Sparziele | nein |
| `szenario` | „Was, wenn …?“ exakt durchrechnen | nein |
| `buchung_anlegen` | Ausgabe/Einnahme anlegen (z. B. Beleg) | ja |
| `erledigt_markieren` | Abhaken / wieder öffnen | ja |
| `kontostand_setzen` | Konto, Notgroschen, Steuer-Topf | ja |

## Einmalige Einrichtung (Supabase-Dashboard)
1. Authentication → OAuth Server → **aktivieren**.
2. Authorization Path / Site: `https://financebaby.netlify.app/oauth/consent`.
3. **Dynamic Client Registration** erlauben (damit Claude sich selbst registrieren kann).

## In Claude verbinden
Einstellungen → Konnektoren → Eigenen Konnektor hinzufügen → URL `https://financebaby.netlify.app/mcp` → Verbinden → anmelden → „Zugriff erlauben“.
Verbundene Apps lassen sich im Profil wieder trennen.
