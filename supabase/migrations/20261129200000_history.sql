/*
  Kontoverlauf: importierte Kontoauszüge (CSV) für die Jahresübersicht.
  Getrennt von bank_transactions: Importiert wird nur, was vor dem Start der Bankanbindung liegt.
  key verhindert Doppelungen bei wiederholtem oder überlappendem Import.
*/
CREATE TABLE IF NOT EXISTS public.history_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account text NOT NULL,
  date date NOT NULL,
  amount numeric NOT NULL,
  counterparty text,
  remittance text,
  key text NOT NULL,
  grp text NOT NULL CHECK (grp IN ('einnahme', 'ausgabe', 'transfer')),
  category text NOT NULL,
  area text NOT NULL DEFAULT 'privat' CHECK (area IN ('privat', 'firma')),
  project text,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid REFERENCES public.families(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (created_by, key)
);
CREATE INDEX IF NOT EXISTS history_transactions_date_idx ON public.history_transactions(date);

ALTER TABLE public.history_transactions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.history_transactions FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.history_transactions TO authenticated;
CREATE POLICY "read: owner or family" ON public.history_transactions FOR SELECT TO authenticated USING (public.can_access(created_by, family_id));
CREATE POLICY "create: as yourself" ON public.history_transactions FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid() AND public.can_use_family(family_id));
CREATE POLICY "update: owner or family" ON public.history_transactions FOR UPDATE TO authenticated USING (public.can_access(created_by, family_id)) WITH CHECK (public.can_access(created_by, family_id));
CREATE POLICY "delete: owner" ON public.history_transactions FOR DELETE TO authenticated USING (created_by = auth.uid());
