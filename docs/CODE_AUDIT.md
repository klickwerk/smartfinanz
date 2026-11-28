# smartfinanz – Code-Inventur (Stand 28.11.2026)

> **Update 28.11.2026 – erledigt:** Toter Code entfernt (Abschnitt 3, außer `constants/familyMembers.ts`, das noch der `PermissionsContext` nutzt; DB-Typen folgen mit dem Redesign). F1 (Erledigt-Status wird in `occurrence_completions` gespeichert), F2 (Vorzeichen-Regel in DB + `signedAmount()`), F3 (Familie lädt einmal über `FamilyProvider`; Zusammenlegung mit `PermissionsContext` folgt beim Familien-Umbau), F4 (Services verlassen sich auf RLS), F5 (Namen aus Profilen). Zusätzlich: Personen-Filter auf der Startseite (filterte nach Namen statt IDs), Summe „Überfällig“ (Gehalt zählte als Ausgabe), dauerhaft sichtbares Fake-Erfolgsbanner bei Sparzielen, wiederkehrende Termine verschwanden am Fälligkeitstag (jetzt ab Vormonat sichtbar). Wiederholungslogik in `services/recurrence.ts` mit Tests (`npm test`).

Basis: Branch `main` nach Relaunch Phase 1 (≈ 13.900 Zeilen in `src/`).

## 1. Echte Funktionsfehler (zuerst beheben)

| # | Problem | Wo | Folge |
|---|---|---|---|
| F1 | **Erledigt-Markierung wiederkehrender Buchungen wird nur im Speicher gehalten** (`completedGeneratedIds`) | `services/TransactionService.ts` `markCompleted`, `hooks/useTransactions.ts` | Monatliches Gehalt im Februar abhaken → nach Neuladen wieder offen. Planung nicht verlässlich. |
| F2 | **Vorzeichen doppelt kodiert**: Ausgaben werden negativ gespeichert *und* haben `type = 'expense'` | `TransactionForm.tsx`, 22× `Math.abs` im Code | Fehlerquelle bei jeder Summe; jede Berechnung muss raten. |
| F3 | **Familie wird zweimal geladen** – `PermissionsContext` (501 Z.) und `useFamilyMemberships` holen dieselben Daten getrennt, dazu lädt jede Seite den Hook neu | `context/PermissionsContext.tsx`, `hooks/useFamilyMemberships.ts` | Mehrfache Abfragen, Zustände können auseinanderlaufen. |
| F4 | Services laden nur `created_by = ich` | `*Service.ts` (`.eq('created_by', userId)`) | Gemeinsame Familien-Daten sind trotz neuer DB-Regeln unsichtbar. |
| F5 | Projekt-Teilnehmer zeigen die User-ID statt Namen | `services/ProjectService.ts` Z. ~52 | „c739bf03…“ statt „Henny“. |

## 2. Attrappen (UI ohne Funktion)

Diese Einstellungen sehen fertig aus, speichern aber nichts oder nur lokal im Browser:

- `PersonalDataModal`, `NotificationsModal`, `AccountSecurityModal` (nur `alert`), `DataManagementModal` (Fake-Timer), `AppSecurityModal` („Mock security settings“), `PermissionsModal` (wird nirgends geöffnet).
- Währung, Design, Startansicht: nur `localStorage` → pro Gerät anders, nicht im Konto. Die DB-Tabelle `user_settings` existiert, wird aber nie benutzt.

**Empfehlung:** Attrappen ausblenden, bis sie echt sind. Einstellungen in `user_settings` speichern.

## 3. Toter Code (kann weg)

| Datei | Zeilen | Grund |
|---|---|---|
| `utils/transactionUtils.ts` | 269 | Alte Kopie von Funktionen, die in `TransactionService` stehen; nirgends importiert. |
| `components/transactions/TransactionsList.tsx` | – | Nirgends verwendet. |
| `components/settings/PermissionsModal.tsx` | 405 | Nirgends geöffnet. |
| `data/mockData.ts` | 10 | Nur leere Arrays; ein Import in `Settings.tsx`. |
| `constants/familyMembers.ts` | – | Hart kodierte „Gesamt/Haushalt“-Einträge, ersetzt durch `useFamilyMemberships`. |
| Handgeschriebene DB-Typen + Dummy-Client in `lib/supabaseClient.ts` | ~250 | Durch generierte Supabase-Typen ersetzen. |
| 27 unbenutzte Variablen/Props | – | `tsc` meldet sie (TS6133). |

≈ **1.200 Zeilen** können ersatzlos entfallen.

## 4. Wiederholungen → wiederverwendbare Bausteine

| Muster | Vorkommen | Neuer Baustein |
|---|---|---|
| Modal-Gerüst (`fixed inset-0 …`, Header, Schließen-Button, Scroll-Lock) | 22 Dateien | `<Modal title onClose>` |
| Primär-Button `bg-gradient-to-r from-turquoise-500 to-turquoise-400 …` | 24× | `<Button variant="primary">` |
| Eingabefeld-Klassen `bg-white/5 border border-white/10 rounded-xl px-4 py-3` | 12× | `<Input>`, `<Select>`, `<Field label>` |
| Personen-/Haushalt-Umschalter + Untertitel-Logik | 4 Seiten | `<MemberSwitcher>` + `useMemberFilter()` |
| Leerzustände („Noch keine Budgets …“) | mehrere Seiten | `<EmptyState icon title text action>` |
| Bestätigen-Dialoge (Löschen, Rolle ändern) | 5+ | `<ConfirmDialog>` |
| Betrag formatieren inline (`toLocaleString`, `Intl`) | 9× neben `formatUtils` | nur noch `formatCurrency()` |
| Karten-Container | `GlassCard` (12 Nutzer) | behalten → `Card` im neuen Design |

## 5. Struktur

- **Riesendateien aufteilen:** `PlanningBoard.tsx` (759), `TransactionService.ts` (704; Datenzugriff + Wiederholungslogik + Statistik in einem), `FamilyManagementModal.tsx` (559), `PermissionsContext.tsx` (501), `TransactionForm.tsx` (464).
- **TransactionService trennen:** `transactionsApi.ts` (Supabase) · `recurrence.ts` (Wiederholungen erzeugen) · `stats.ts` (Monats-/Jahreswerte). Letztere sind reine Funktionen und gut testbar.
- **Kein Router:** Navigation über `activeTab`-State → kein Zurück-Button, keine Links auf Unterseiten. Für die PWA `react-router` einführen.
- **i18n halb fertig:** nur Navigation und Einstellungen übersetzt (12 Dateien), Rest fest Deutsch. Entweder konsequent Deutsch oder konsequent übersetzen.
- **Themes** laden Hintergrundfotos von pexels.com (10 Themes) → langsam, extern. Durch Design-Tokens ersetzen.
- **Keine Tests.** Mit `stats.ts`/`recurrence.ts` anfangen (Vitest).

## 6. Vorschlag Reihenfolge

1. **Aufräumen** (Abschnitt 3) – risikolos, ~1 Stunde.
2. **Fehler F1–F5** – Datenmodell für erledigte Wiederholungen, Vorzeichen vereinheitlichen (Migration: Beträge positiv, `type` entscheidet), Familie aus einem Context.
3. **UI-Bausteine** (Abschnitt 4) passend zum neuen Design aus der Design-Session bauen – dann ist das Redesign hauptsächlich Austausch der Bausteine.
4. **Struktur** (Router, Service-Aufteilung, Tests).
