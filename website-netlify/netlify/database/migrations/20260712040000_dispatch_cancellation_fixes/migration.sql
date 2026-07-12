-- Critical production fixes (2026-06): dispatch state machine, customer
-- cancellation trail, past-date guard, and missing indexes.
-- Idempotent: safe to re-apply.

-- Bookings: payment method + Reserved→Assigned dispatch trail + cancellation.
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "payment_method" text DEFAULT '' NOT NULL;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "reserved_at" timestamp with time zone;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "reserved_by" integer;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "cancelled_at" timestamp with time zone;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "cancellation_reason" text DEFAULT '' NOT NULL;
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "cancellation_fee_kobo" bigint;

-- Missing indexes surfaced by the database audit.
CREATE INDEX IF NOT EXISTS "bookings_status_created_idx" ON "bookings" ("status", "created_at");
CREATE INDEX IF NOT EXISTS "jobs_status_idx" ON "jobs" ("status");
CREATE INDEX IF NOT EXISTS "jobs_booking_idx" ON "jobs" ("booking_id");
CREATE INDEX IF NOT EXISTS "contact_messages_status_idx" ON "contact_messages" ("status");
CREATE INDEX IF NOT EXISTS "users_role_idx" ON "users" ("role");
CREATE INDEX IF NOT EXISTS "mechanics_status_online_idx" ON "mechanics" ("status", "online");

-- Database-level guard: bookings can never be scheduled for a past date
-- (Africa/Lagos calendar). Time-of-day precision is enforced at the API layer.
CREATE OR REPLACE FUNCTION booking_not_in_past() RETURNS trigger AS $$
BEGIN
  IF NEW.preferred_date IS NOT NULL
     AND NEW.preferred_date <> ''
     AND NEW.preferred_date ~ '^\d{4}-\d{2}-\d{2}$'
     AND NEW.preferred_date < to_char(now() AT TIME ZONE 'Africa/Lagos', 'YYYY-MM-DD') THEN
    RAISE EXCEPTION 'booking_in_past' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS bookings_no_past ON "bookings";
CREATE TRIGGER bookings_no_past BEFORE INSERT ON "bookings"
  FOR EACH ROW EXECUTE FUNCTION booking_not_in_past();
