/*
  Steuer & SVS: Angaben für die Schätzung je Jahr (Lohn laut Lohnzettel, einbehaltene Lohnsteuer,
  Familienbonus Plus, Rücklagenquote für Firmeneinnahmen).
*/
CREATE TABLE IF NOT EXISTS public.tax_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  year int NOT NULL,
  employment_taxable numeric NOT NULL DEFAULT 0,
  withheld_tax numeric NOT NULL DEFAULT 0,
  familienbonus numeric NOT NULL DEFAULT 0,
  reserve_rate numeric NOT NULL DEFAULT 0.4,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid REFERENCES public.families(id) ON DELETE CASCADE,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (created_by, year)
);
ALTER TABLE public.tax_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.tax_settings FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tax_settings TO authenticated;
CREATE POLICY "read: owner or family" ON public.tax_settings FOR SELECT TO authenticated USING (public.can_access(created_by, family_id));
CREATE POLICY "create: as yourself" ON public.tax_settings FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid() AND public.can_use_family(family_id));
CREATE POLICY "update: owner" ON public.tax_settings FOR UPDATE TO authenticated USING (created_by = auth.uid()) WITH CHECK (created_by = auth.uid());
CREATE POLICY "delete: owner" ON public.tax_settings FOR DELETE TO authenticated USING (created_by = auth.uid());
