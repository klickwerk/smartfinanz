/*
  # Einfache, einheitliche Zugriffsregeln (RLS)

  Probleme vorher:
  - Budgets und Projekte konnten nur MIT Familie angelegt werden (Insert wurde stillschweigend abgelehnt).
  - project_history und project_participants hatten RLS ohne Policies -> komplett gesperrt.
  - Jede Tabelle hatte eigene, leicht abweichende Unterabfragen auf family_members.

  Neu: eine Regel für alles.
  Zugriff hat, wer den Datensatz angelegt hat ODER Mitglied der zugeordneten Familie ist.
  Die Prüfung läuft über SECURITY-DEFINER-Funktionen, dadurch keine RLS-Rekursion.
*/

-- Zentrale Hilfsfunktionen -------------------------------------------------

CREATE OR REPLACE FUNCTION public.can_access(p_created_by uuid, p_family_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL AND (
    p_created_by = auth.uid()
    OR (p_family_id IS NOT NULL AND EXISTS (
      SELECT 1 FROM family_members WHERE family_id = p_family_id AND user_id = auth.uid()
    ))
  );
$$;

CREATE OR REPLACE FUNCTION public.can_use_family(p_family_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p_family_id IS NULL OR EXISTS (
    SELECT 1 FROM family_members WHERE family_id = p_family_id AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_project(p_project_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM projects p WHERE p.id = p_project_id AND public.can_access(p.created_by, p.family_id)
  );
$$;

CREATE OR REPLACE FUNCTION public.shares_family_with(p_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM family_members a
    JOIN family_members b ON a.family_id = b.family_id
    WHERE a.user_id = auth.uid() AND b.user_id = p_user_id
  );
$$;

REVOKE ALL ON FUNCTION public.can_access(uuid, uuid), public.can_use_family(uuid),
  public.can_access_project(uuid), public.shares_family_with(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access(uuid, uuid), public.can_use_family(uuid),
  public.can_access_project(uuid), public.shares_family_with(uuid) TO authenticated;

-- Alte Policies entfernen ----------------------------------------------------

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT tablename, policyname FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename IN ('transactions', 'budgets', 'projects', 'project_history', 'project_participants')
  LOOP
    EXECUTE format('DROP POLICY %I ON public.%I', r.policyname, r.tablename);
  END LOOP;
END $$;

-- transactions, budgets, projects: gleiche Regel ----------------------------

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['transactions', 'budgets', 'projects'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY "read: owner or family" ON public.%I
      FOR SELECT TO authenticated USING (public.can_access(created_by, family_id))$p$, t);
    EXECUTE format($p$CREATE POLICY "create: as yourself" ON public.%I
      FOR INSERT TO authenticated
      WITH CHECK (created_by = auth.uid() AND public.can_use_family(family_id))$p$, t);
    EXECUTE format($p$CREATE POLICY "update: owner or family" ON public.%I
      FOR UPDATE TO authenticated USING (public.can_access(created_by, family_id))
      WITH CHECK (public.can_access(created_by, family_id) AND public.can_use_family(family_id))$p$, t);
    EXECUTE format($p$CREATE POLICY "delete: owner or family" ON public.%I
      FOR DELETE TO authenticated USING (public.can_access(created_by, family_id))$p$, t);
  END LOOP;
END $$;

-- Projektverlauf und Teilnehmer: Zugriff über das Projekt ------------------

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['project_history', 'project_participants'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY "all: via project" ON public.%I
      FOR ALL TO authenticated USING (public.can_access_project(project_id))
      WITH CHECK (public.can_access_project(project_id))$p$, t);
  END LOOP;
END $$;

-- Profile: Familienmitglieder sehen gegenseitig Name und E-Mail -------------

DROP POLICY IF EXISTS "Users can read family profiles" ON public.profiles;
CREATE POLICY "Users can read family profiles" ON public.profiles
  FOR SELECT TO authenticated USING (public.shares_family_with(id));
