/*
  # Härtung nach Supabase Security Advisor
  - Ohne Login kein Zugriff auf Tabellen oder Funktionen (anon).
  - Feste search_path für alle SECURITY-DEFINER- und Trigger-Funktionen.
  - handle_new_user ist ein Trigger und nicht per API aufrufbar.
*/
REVOKE ALL ON public.transactions, public.budgets, public.projects, public.project_history,
  public.project_participants, public.families, public.family_members, public.profiles,
  public.user_settings FROM anon;

ALTER FUNCTION public.handle_new_user() SET search_path = public;
ALTER FUNCTION public.update_updated_at_column() SET search_path = public;
ALTER FUNCTION public.invite_family_member(text, uuid, text, text) SET search_path = public;
ALTER FUNCTION public.invite_family_member(text, uuid, text, text, uuid) SET search_path = public;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.invite_family_member(text, uuid, text, text),
  public.invite_family_member(text, uuid, text, text, uuid),
  public.is_family_admin(uuid, uuid), public.is_family_member(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.invite_family_member(text, uuid, text, text),
  public.invite_family_member(text, uuid, text, text, uuid),
  public.is_family_admin(uuid, uuid), public.is_family_member(uuid, uuid) TO authenticated;
