/*
  Prüf-Liste: jede Buchung (Bank und importierter Verlauf) kann als geprüft markiert werden.
  edited_by: wer eine importierte Buchung zuletzt umgeordnet hat.
*/
ALTER TABLE public.bank_transactions ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
ALTER TABLE public.history_transactions ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
ALTER TABLE public.history_transactions ADD COLUMN IF NOT EXISTS edited_by text CHECK (edited_by IN ('du', 'claude', 'regel'));
CREATE INDEX IF NOT EXISTS bank_transactions_reviewed_idx ON public.bank_transactions(booking_date) WHERE reviewed_at IS NULL;
CREATE INDEX IF NOT EXISTS history_transactions_reviewed_idx ON public.history_transactions(date) WHERE reviewed_at IS NULL;
