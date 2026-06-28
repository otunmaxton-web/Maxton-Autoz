CREATE TABLE "service_features" (
	"id" serial PRIMARY KEY,
	"service_slug" text NOT NULL,
	"feature_name" text NOT NULL,
	"display_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "short_description" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "image_url" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "weekly_price_kobo" bigint;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "monthly_price_kobo" bigint;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "custom_quote" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "service_features_service_idx" ON "service_features" ("service_slug","display_order");