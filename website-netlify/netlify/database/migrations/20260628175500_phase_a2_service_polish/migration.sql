-- A.2 — Service detail page enrichment: gallery, FAQs, reviews.

-- Multi-image gallery for service detail pages (Cloudinary URLs).
ALTER TABLE "services" ADD COLUMN "gallery_images" jsonb DEFAULT '[]' NOT NULL;

-- Admin-curated FAQs per sub-service (accordion section on detail page).
CREATE TABLE IF NOT EXISTS "service_faqs" (
  "id" serial PRIMARY KEY NOT NULL,
  "service_slug" text NOT NULL,
  "question" text NOT NULL,
  "answer" text NOT NULL,
  "display_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "service_faqs_service_idx"
  ON "service_faqs" ("service_slug", "display_order");

-- Customer-submitted reviews per sub-service. Admin moderates before publish.
CREATE TABLE IF NOT EXISTS "service_reviews" (
  "id" serial PRIMARY KEY NOT NULL,
  "service_slug" text NOT NULL,
  "user_id" text,
  "customer_name" text DEFAULT '' NOT NULL,
  "rating" integer DEFAULT 5 NOT NULL,
  "comment" text DEFAULT '' NOT NULL,
  "photo_url" text,
  "approved" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "service_reviews_service_idx"
  ON "service_reviews" ("service_slug", "approved", "created_at");
