/*
  # Design Renew: Ringe und Konten

  - transactions / budgets: ring (muss | kann | firma), kind (fix | schwankt),
    transactions.flexible_until ("kann warten bis").
    Einnahmen haben keinen Ring (NULL).
  - accounts: Konto, Notgroschen, Steuer-Topf mit Stand. Grundlage für
    "Frei bis zum Gehalt" und Autonomie.
  - user_settings.theme speichert die Farbwelt (Nebula, Polarlicht, Tiefsee, Sternenstaub).
*/
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS ring text CHECK (ring IN ('muss', 'kann', 'firma')),
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'fix' CHECK (kind IN ('fix', 'schwankt')),
  ADD COLUMN IF NOT EXISTS flexible_until date;

ALTER TABLE public.budgets
  ADD COLUMN IF NOT EXISTS ring text NOT NULL DEFAULT 'muss' CHECK (ring IN ('muss', 'kann', 'firma')),
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'schwankt' CHECK (kind IN ('fix', 'schwankt'));

-- Bestehende Ausgaben vorbelegen: alles Muss, außer typischen Kann-Kategorien
UPDATE public.transactions
SET ring = CASE WHEN category IN ('Freizeit', 'Unterhaltung', 'Reisen', 'Shopping', 'Restaurant') THEN 'kann' ELSE 'muss' END
WHERE type = 'expense' AND ring IS NULL;

CREATE TABLE IF NOT EXISTS public.accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('konto', 'notgroschen', 'steuer')),
  balance numeric NOT NULL DEFAULT 0,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid REFERENCES public.families(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.accounts FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.accounts TO authenticated;

CREATE POLICY "read: owner or family" ON public.accounts
  FOR SELECT TO authenticated USING (public.can_access(created_by, family_id));
CREATE POLICY "create: as yourself" ON public.accounts
  FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid() AND public.can_use_family(family_id));
CREATE POLICY "update: owner or family" ON public.accounts
  FOR UPDATE TO authenticated USING (public.can_access(created_by, family_id))
  WITH CHECK (public.can_access(created_by, family_id) AND public.can_use_family(family_id));
CREATE POLICY "delete: owner or family" ON public.accounts
  FOR DELETE TO authenticated USING (public.can_access(created_by, family_id));

DROP TRIGGER IF EXISTS accounts_updated_at ON public.accounts;
CREATE TRIGGER accounts_updated_at BEFORE UPDATE ON public.accounts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
