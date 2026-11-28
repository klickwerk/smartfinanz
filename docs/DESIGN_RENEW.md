# Design Renew – Umsetzungsstand

Design: „smartfinanz – Design Renew“ (Claude-Canvas) · Konzept: „financebaby – Analyse & Zwiebel-Konzept“ (Claude Doc).

## Umgesetzt (28.11.2026)
- **Datenmodell:** `transactions.ring/kind/flexible_until`, `budgets.ring/kind`, Tabelle `accounts` (Konto, Notgroschen, Steuer-Topf), Farbwelt in `user_settings.theme`.
- **`services/forecast.ts`** – eine Rechenfunktion für alle Screens (Monat, Ringe, Als Nächstes, Frei bis zum Gehalt, Autonomie), mit Tests.
- **UI-Bausteine** (`src/ui`): Glass-Karte, RingStack (Zwiebel), SingleRing, Segmented, Sheet, Row, Toggle, Pill, Farbwelten (Nebula, Polarlicht, Tiefsee, Sternenstaub).
- **Responsive Shell** (`src/app/Shell.tsx`): Handy < 700 px schwebende Tab-Leiste + Plus, Tablet obere Leiste, Desktop ≥ 1100 px Seitenleiste. Personen-Filter gilt überall.
- **Screens** (`src/screens`): Heute, Ringe, Planung, Ziele, Erfassen (Sheet), Profil. Login im neuen Look.
- Alte Oberfläche (Dashboard, PlanningBoard, Budgets, Projekte, Einstellungs-Attrappen) entfernt.

## Offen (nächste Schritte laut Konzept)
- „Frag dein Geld“ / Szenarien: Edge Function `ask` + Szenario-Modell (`scenarios`), Freigaben im Profil.
- Steuer-Topf-Berechnung (`tax_params`, `tax_profile`, Fragebogen) – aktuell nur Stand + SVS-Termine.
- Mitglieder ohne Login & Selbständigkeit (`members`, `business`) – „Mitglied anlegen“-Flow; heute noch altes Familien-Fenster.
- Einnahmen mit Bandbreite und Quelle, Ringfarben pro Haushalt.
- Planung: Woche/Jahr-Ansicht (heute: Monat).
