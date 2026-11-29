/*
  Firmentopf: Projekte an Posten, Bankumsätzen und Regeln; Privatentnahmen aus der Firma.
*/
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS project text;
ALTER TABLE public.bank_transactions ADD COLUMN IF NOT EXISTS project text;
ALTER TABLE public.bank_rules ADD COLUMN IF NOT EXISTS project text;

CREATE TABLE IF NOT EXISTS public.company_withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date date NOT NULL DEFAULT current_date,
  amount numeric NOT NULL CHECK (amount > 0),
  note text,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid REFERENCES public.families(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.company_withdrawals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.company_withdrawals FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.company_withdrawals TO authenticated;
CREATE POLICY "read: owner or family" ON public.company_withdrawals FOR SELECT TO authenticated USING (public.can_access(created_by, family_id));
CREATE POLICY "create: as yourself" ON public.company_withdrawals FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid() AND public.can_use_family(family_id));
CREATE POLICY "update: owner or family" ON public.company_withdrawals FOR UPDATE TO authenticated USING (public.can_access(created_by, family_id)) WITH CHECK (public.can_access(created_by, family_id));
CREATE POLICY "delete: owner or family" ON public.company_withdrawals FOR DELETE TO authenticated USING (public.can_access(created_by, family_id));
