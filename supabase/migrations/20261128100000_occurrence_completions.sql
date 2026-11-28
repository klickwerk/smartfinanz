/*
  # Erledigte Termine wiederkehrender Buchungen dauerhaft speichern

  Vorher wurde "erledigt" für wiederkehrende Buchungen (z. B. Gehalt im März) nur im
  Browser-Speicher gehalten und war nach dem Neuladen weg.

  occurrence_id: stabile ID des Termins, z. B. "<transaction-id>_monthly_2026_2_10"
  source_id:     ID der Ursprungsbuchung (oder des Budgets)
  Zugriff:       wie bei Buchungen – Ersteller oder Familie.

  Zusätzlich: Vorzeichen-Regel für Beträge (Ausgaben <= 0, Einnahmen >= 0),
  damit Summen nie raten müssen.
*/
CREATE TABLE IF NOT EXISTS public.occurrence_completions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  occurrence_id text NOT NULL,
  source_id text NOT NULL,
  completed_date date NOT NULL DEFAULT current_date,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid REFERENCES public.families(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (occurrence_id, created_by)
);

CREATE INDEX IF NOT EXISTS occurrence_completions_source_idx ON public.occurrence_completions (source_id);

ALTER TABLE public.occurrence_completions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.occurrence_completions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.occurrence_completions TO authenticated;

CREATE POLICY "read: owner or family" ON public.occurrence_completions
  FOR SELECT TO authenticated USING (public.can_access(created_by, family_id));
CREATE POLICY "create: as yourself" ON public.occurrence_completions
  FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid() AND public.can_use_family(family_id));
CREATE POLICY "delete: owner or family" ON public.occurrence_completions
  FOR DELETE TO authenticated USING (public.can_access(created_by, family_id));

-- Vorzeichen-Regel (bestehende Daten erfüllen sie bereits)
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_amount_sign;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_amount_sign
  CHECK ((type = 'expense' AND amount <= 0) OR (type = 'income' AND amount >= 0));
