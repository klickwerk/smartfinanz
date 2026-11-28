/*
  # Bankanbindung (Enable Banking, nur lesend / AIS)

  bank_auth_states   – kurzlebige state-Werte für den Rücksprung von der Bank (CSRF-Schutz)
  bank_connections   – eine Freigabe (Enable-Banking-Session) pro Bank, mit Ablaufdatum
  bank_accounts      – Konten aus der Freigabe, mit letztem Saldo
  bank_transactions  – importierte Umsätze; Abgleich mit geplanten Posten

  Zugriff wie überall: Ersteller oder Familie (can_access). Schreiben passiert
  ausschließlich über die Edge Function "bank" mit dem Token der Person.
  Beim Trennen werden Konten und importierte Bankumsätze mitgelöscht (ON DELETE CASCADE);
  selbst übernommene Buchungen bleiben als normale Buchungen erhalten.
*/
CREATE TABLE IF NOT EXISTS public.bank_auth_states (
  state text PRIMARY KEY,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  aspsp_name text NOT NULL,
  aspsp_country text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bank_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id text NOT NULL UNIQUE,
  aspsp_name text NOT NULL,
  aspsp_country text NOT NULL,
  valid_until timestamptz,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'error')),
  last_synced_at timestamptz,
  last_error text,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid REFERENCES public.families(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bank_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  connection_id uuid NOT NULL REFERENCES public.bank_connections(id) ON DELETE CASCADE,
  uid text NOT NULL,
  name text,
  iban_last4 text,
  currency text,
  balance numeric,
  balance_type text,
  balance_at timestamptz,
  include_in_konto boolean NOT NULL DEFAULT true,
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid REFERENCES public.families(id) ON DELETE SET NULL,
  UNIQUE (connection_id, uid)
);

CREATE TABLE IF NOT EXISTS public.bank_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.bank_accounts(id) ON DELETE CASCADE,
  external_key text NOT NULL,
  booking_date date NOT NULL,
  amount numeric NOT NULL,           -- vorzeichenrichtig: Abbuchung < 0, Gutschrift > 0
  currency text NOT NULL DEFAULT 'EUR',
  counterparty text,
  remittance text,
  status text NOT NULL DEFAULT 'BOOK',
  review_state text NOT NULL DEFAULT 'new' CHECK (review_state IN ('new', 'matched', 'booked', 'ignored')),
  matched_id text,                   -- id der geplanten Buchung oder des Wiederholungstermins
  created_by uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  family_id uuid REFERENCES public.families(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (account_id, external_key)
);
CREATE INDEX IF NOT EXISTS bank_transactions_review_idx ON public.bank_transactions (review_state, booking_date);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['bank_auth_states', 'bank_connections', 'bank_accounts', 'bank_transactions'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
  END LOOP;
END $$;

CREATE POLICY "own states" ON public.bank_auth_states FOR ALL TO authenticated
  USING (created_by = auth.uid()) WITH CHECK (created_by = auth.uid());

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['bank_connections', 'bank_accounts', 'bank_transactions'] LOOP
    EXECUTE format($p$CREATE POLICY "read: owner or family" ON public.%I FOR SELECT TO authenticated USING (public.can_access(created_by, family_id))$p$, t);
    EXECUTE format($p$CREATE POLICY "create: as yourself" ON public.%I FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid() AND public.can_use_family(family_id))$p$, t);
    EXECUTE format($p$CREATE POLICY "update: owner or family" ON public.%I FOR UPDATE TO authenticated USING (public.can_access(created_by, family_id)) WITH CHECK (public.can_access(created_by, family_id))$p$, t);
    EXECUTE format($p$CREATE POLICY "delete: owner" ON public.%I FOR DELETE TO authenticated USING (created_by = auth.uid())$p$, t);
  END LOOP;
END $$;
