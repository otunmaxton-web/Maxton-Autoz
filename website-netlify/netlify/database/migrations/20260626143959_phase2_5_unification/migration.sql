CREATE TABLE "jobs" (
	"id" serial PRIMARY KEY,
	"booking_id" integer NOT NULL,
	"mechanic_id" integer NOT NULL,
	"status" text DEFAULT 'offered' NOT NULL,
	"offered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"accepted_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"cancel_reason" text,
	"price_paid_kobo" bigint,
	"notes" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mechanics" (
	"id" serial PRIMARY KEY,
	"user_id" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"online" boolean DEFAULT false NOT NULL,
	"lat" numeric(10,7),
	"lng" numeric(10,7),
	"rating" numeric(3,2),
	"specialties" jsonb DEFAULT '[]' NOT NULL,
	"docs" jsonb DEFAULT '{}' NOT NULL,
	"last_seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "sub_service_id" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "lat" numeric(10,7);--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "lng" numeric(10,7);--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "address" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "price_kobo" bigint;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "provider_id" integer;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "provider_name" text;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "legacy_fastapi_id" integer;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "year_int" integer;--> statement-breakpoint
ALTER TABLE "vehicles" ADD COLUMN "kobo_price_default" bigint;--> statement-breakpoint
CREATE INDEX "bookings_provider_idx" ON "bookings" ("provider_id","status");--> statement-breakpoint
CREATE INDEX "jobs_mechanic_idx" ON "jobs" ("mechanic_id","status");--> statement-breakpoint
CREATE INDEX "jobs_booking_idx" ON "jobs" ("booking_id");--> statement-breakpoint
CREATE INDEX "mechanics_user_idx" ON "mechanics" ("user_id");--> statement-breakpoint
CREATE INDEX "mechanics_status_idx" ON "mechanics" ("status","online");--> statement-breakpoint
CREATE INDEX "vehicles_legacy_idx" ON "vehicles" ("legacy_fastapi_id");