/*
  Schulden & Raten: Laufzeiten, Schlussrate, Restsaldo und laufende Kosten (Zinsen, Zahlschutz).
  transactions.end_date: wiederkehrende Posten enden nach diesem Tag (letzte Rate).
*/
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS end_date date;

CREATE TABLE IF NOT EXISTS public.debts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  creditor text,
  reference text,
  monthly_rate numeric NOT NULL CHECK (monthly_rate >= 0),
  first_date date,
  end_date date,
  final_rate numeric,
  balance numeric,
  balance_date date,
  monthly_cost numeric,
  note text,
  transaction_id uuid REFERENCES public.transactions(id) ON DELETE SET NULL,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid REFERENCES public.families(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.debts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.debts FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.debts TO authenticated;
CREATE POLICY "read: owner or family" ON public.debts FOR SELECT TO authenticated USING (public.can_access(created_by, family_id));
CREATE POLICY "create: as yourself" ON public.debts FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid() AND public.can_use_family(family_id));
CREATE POLICY "update: owner or family" ON public.debts FOR UPDATE TO authenticated USING (public.can_access(created_by, family_id)) WITH CHECK (public.can_access(created_by, family_id));
CREATE POLICY "delete: owner or family" ON public.debts FOR DELETE TO authenticated USING (public.can_access(created_by, family_id));
