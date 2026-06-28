-- Phase 5 Booking Intelligence: persist service-specific captured field values
-- on each booking row so the dispatcher/mechanic can see them. Default empty
-- object means existing rows remain valid.
ALTER TABLE "bookings" ADD COLUMN "booking_fields" jsonb DEFAULT '{}' NOT NULL;
