/*
  Monatsabschluss: welche Schritte für einen Monat erledigt sind (Steuer-Topf, Rücklagen, Prüfen …).
  Dazu ein eigener Kontostand für den Rücklagen-Topf (Zweck-Rücklagen).
*/
CREATE TABLE IF NOT EXISTS public.month_closings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  month text NOT NULL CHECK (month ~ '^\d{4}-\d{2}$'),
  steps jsonb NOT NULL DEFAULT '{}'::jsonb,
  closed_at timestamptz,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid REFERENCES public.families(id) ON DELETE CASCADE,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (created_by, month)
);
ALTER TABLE public.month_closings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.month_closings FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.month_closings TO authenticated;
CREATE POLICY "read: owner or family" ON public.month_closings FOR SELECT TO authenticated USING (public.can_access(created_by, family_id));
CREATE POLICY "create: as yourself" ON public.month_closings FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid() AND public.can_use_family(family_id));
CREATE POLICY "update: owner" ON public.month_closings FOR UPDATE TO authenticated USING (created_by = auth.uid()) WITH CHECK (created_by = auth.uid());
CREATE POLICY "delete: owner" ON public.month_closings FOR DELETE TO authenticated USING (created_by = auth.uid());

ALTER TABLE public.accounts DROP CONSTRAINT IF EXISTS accounts_kind_check;
ALTER TABLE public.accounts ADD CONSTRAINT accounts_kind_check CHECK (kind IN ('konto', 'notgroschen', 'steuer', 'ruecklagen'));
