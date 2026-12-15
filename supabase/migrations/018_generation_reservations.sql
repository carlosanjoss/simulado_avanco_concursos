-- Leases are distinct from completed monthly use; existing counts remain intact.
CREATE TABLE IF NOT EXISTS public."GenerationReservation" (
  "id" text PRIMARY KEY,
  "userId" text NOT NULL REFERENCES public."User"("id") ON DELETE CASCADE,
  "monthKey" text NOT NULL,
  "expiresAt" timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS "GenerationReservation_userId_monthKey_expiresAt_idx"
  ON public."GenerationReservation" ("userId", "monthKey", "expiresAt");
ALTER TABLE public."GenerationReservation" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public."GenerationReservation" FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public."GenerationReservation" TO service_role;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'avanco_app') THEN
    GRANT SELECT, INSERT, DELETE ON public."GenerationReservation" TO avanco_app;
  END IF;
END $$;
