/*
  Automatische Kontierung von Bankumsätzen und Feedback an die KI.

  bank_transactions: budget_id, category, ring, person_id, kind_of (budget/plan/transfer/income/expense), classified_by
  review_state 'auto' = automatisch eingeordnet, keine Aktion nötig
  bank_rules: gelernte Zuordnungen ("enthält … → Budget/Kategorie/Person")
  finance_todos: answer + Status 'answered' = Antwort liegt vor, Claude arbeitet sie ab
*/
ALTER TABLE public.bank_transactions
  ADD COLUMN IF NOT EXISTS budget_id uuid REFERENCES public.budgets(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS category text,
  ADD COLUMN IF NOT EXISTS ring text CHECK (ring IN ('muss', 'kann', 'firma')),
  ADD COLUMN IF NOT EXISTS person_id uuid REFERENCES public.household_people(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS kind_of text CHECK (kind_of IN ('budget', 'plan', 'transfer', 'income', 'expense')),
  ADD COLUMN IF NOT EXISTS classified_by text CHECK (classified_by IN ('regel', 'gelernt', 'du', 'claude'));
CREATE INDEX IF NOT EXISTS bank_transactions_budget_idx ON public.bank_transactions(budget_id, booking_date);

ALTER TABLE public.bank_transactions DROP CONSTRAINT IF EXISTS bank_transactions_review_state_check;
ALTER TABLE public.bank_transactions ADD CONSTRAINT bank_transactions_review_state_check
  CHECK (review_state IN ('new', 'matched', 'booked', 'ignored', 'auto'));

CREATE TABLE IF NOT EXISTS public.bank_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pattern text NOT NULL CHECK (length(trim(pattern)) >= 3),
  kind_of text NOT NULL CHECK (kind_of IN ('budget', 'transfer', 'income', 'expense')),
  budget_id uuid REFERENCES public.budgets(id) ON DELETE CASCADE,
  category text,
  ring text CHECK (ring IN ('muss', 'kann', 'firma')),
  person_id uuid REFERENCES public.household_people(id) ON DELETE SET NULL,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid REFERENCES public.families(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.finance_todos ADD COLUMN IF NOT EXISTS answer text;
ALTER TABLE public.finance_todos DROP CONSTRAINT IF EXISTS finance_todos_status_check;
ALTER TABLE public.finance_todos ADD CONSTRAINT finance_todos_status_check CHECK (status IN ('open', 'answered', 'done'));

ALTER TABLE public.bank_rules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bank_rules FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bank_rules TO authenticated;
CREATE POLICY "read: owner or family" ON public.bank_rules FOR SELECT TO authenticated USING (public.can_access(created_by, family_id));
CREATE POLICY "create: as yourself" ON public.bank_rules FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid() AND public.can_use_family(family_id));
CREATE POLICY "update: owner or family" ON public.bank_rules FOR UPDATE TO authenticated USING (public.can_access(created_by, family_id)) WITH CHECK (public.can_access(created_by, family_id));
CREATE POLICY "delete: owner or family" ON public.bank_rules FOR DELETE TO authenticated USING (public.can_access(created_by, family_id));
