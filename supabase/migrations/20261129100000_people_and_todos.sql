/*
  Personen & Bereiche und "Zu klären".

  household_people – Zuordnung ohne eigenes Login: Kinder, Partner, Firma (z. B. Finn, Alex, Klickwerk)
  person_id        – an Posten und Budgets: für wen / welcher Bereich
  finance_todos    – offene Fragen zu Geld: selbst angelegt, von Claude oder automatisch
*/
CREATE TABLE IF NOT EXISTS public.household_people (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  kind text NOT NULL DEFAULT 'person' CHECK (kind IN ('person', 'firma', 'tier')),
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid REFERENCES public.families(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS person_id uuid REFERENCES public.household_people(id) ON DELETE SET NULL;
ALTER TABLE public.budgets ADD COLUMN IF NOT EXISTS person_id uuid REFERENCES public.household_people(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS transactions_person_idx ON public.transactions(person_id);

CREATE TABLE IF NOT EXISTS public.finance_todos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(trim(title)) > 0),
  note text,
  due_date date,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'done')),
  source text NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'claude', 'auto')),
  auto_key text,
  transaction_id uuid REFERENCES public.transactions(id) ON DELETE SET NULL,
  bank_transaction_id uuid REFERENCES public.bank_transactions(id) ON DELETE SET NULL,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid REFERENCES public.families(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  done_at timestamptz
);
-- automatische Hinweise nur einmal anlegen
CREATE UNIQUE INDEX IF NOT EXISTS finance_todos_auto_key ON public.finance_todos(created_by, auto_key) WHERE auto_key IS NOT NULL;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['household_people', 'finance_todos'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format($p$CREATE POLICY "read: owner or family" ON public.%I FOR SELECT TO authenticated USING (public.can_access(created_by, family_id))$p$, t);
    EXECUTE format($p$CREATE POLICY "create: as yourself" ON public.%I FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid() AND public.can_use_family(family_id))$p$, t);
    EXECUTE format($p$CREATE POLICY "update: owner or family" ON public.%I FOR UPDATE TO authenticated USING (public.can_access(created_by, family_id)) WITH CHECK (public.can_access(created_by, family_id))$p$, t);
    EXECUTE format($p$CREATE POLICY "delete: owner or family" ON public.%I FOR DELETE TO authenticated USING (public.can_access(created_by, family_id))$p$, t);
  END LOOP;
END $$;
