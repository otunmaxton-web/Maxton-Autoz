/**
 * Netlify Database (Postgres) schema — source of truth for the whole site.
 *
 * Migrated from the previous external MongoDB collections. Every collection
 * became a table here; `_id (ObjectId)` became an integer `id` serial PK and
 * the public-facing business IDs (booking_id / quote_id / contact_id) are kept
 * as separate unique text columns.
 *
 * After ANY change to this file run `npx drizzle-kit generate` to emit a new
 * migration into netlify/database/migrations (Netlify applies them on deploy).
 */
import { pgTable, serial, text, integer, bigint, boolean, jsonb, numeric, timestamp, index } from "drizzle-orm/pg-core";

/** Registered accounts. role is "user" (customer) or "admin". */
export const users = pgTable(
  "users",
  {
    id: serial().primaryKey(),
    email: text().notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    role: text().notNull().default("user"),
    name: text().notNull().default(""),
    phone: text().notNull().default(""),
    // Forces the user to set a new password on next sign-in (seeded admin = true).
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    // 2026-Q2: email verification flow. New signups land with false until they
    // click the link emailed to them; admin/seeded accounts default to true.
    emailVerified: boolean("email_verified").notNull().default(false),
    // sha256 of the currently-valid refresh token (rotation / reuse detection).
    refreshTokenHash: text("refresh_token_hash"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
);

/** MongoDB-TTL-style rate-limit buckets. expires_at drives expiry (checked in code). */
export const authAttempts = pgTable("auth_attempts", {
  key: text().primaryKey(),
  count: integer().notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Audit log of every admin sign-in. */
export const adminLogins = pgTable("admin_logins", {
  id: serial().primaryKey(),
  userId: text("user_id"),
  email: text(),
  name: text(),
  role: text(),
  ip: text(),
  userAgent: text("user_agent"),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

/** A customer's saved vehicles. */
export const vehicles = pgTable(
  "vehicles",
  {
    id: serial().primaryKey(),
    userId: text("user_id").notNull(),
    make: text().notNull().default(""),
    model: text().notNull().default(""),
    year: text().notNull().default(""),
    plate: text().notNull().default(""),
    color: text().notNull().default(""),
    notes: text().notNull().default(""),
    // 2026-Q2 unification: links to the FastAPI emergency-rescue vehicle row
    // so the mobile app can write here while still referencing legacy IDs.
    // Null for vehicles created via the web UI.
    legacyFastapiId: integer("legacy_fastapi_id"),
    // Numeric mirror of `year` so the mobile app's rescue dispatch logic
    // can do arithmetic without parsing TEXT every time.
    yearInt: integer("year_int"),
    // Default price hint (kobo) the mobile rescue flow can pre-fill from.
    koboPriceDefault: bigint("kobo_price_default", { mode: "number" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byOwner: index("vehicles_owner_idx").on(t.userId, t.createdAt),
    byLegacy: index("vehicles_legacy_idx").on(t.legacyFastapiId),
  }),
);

/** Service bookings (created by /book, anonymous or authenticated). */
export const bookings = pgTable(
  "bookings",
  {
    id: serial().primaryKey(),
    bookingId: text("booking_id").notNull().unique(),
    userId: text("user_id"),
    name: text().notNull().default(""),
    email: text().notNull().default(""),
    phone: text().notNull().default(""),
    service: text().notNull().default(""),
    vehicleMake: text("vehicle_make").notNull().default(""),
    vehicleModel: text("vehicle_model").notNull().default(""),
    vehicleYear: text("vehicle_year").notNull().default(""),
    preferredDate: text("preferred_date").notNull().default(""),
    preferredTime: text("preferred_time").notNull().default(""),
    location: text().notNull().default(""),
    notes: text().notNull().default(""),
    ip: text().notNull().default(""),
    userAgent: text("user_agent").notNull().default(""),
    status: text().notNull().default("pending"),
    source: text().notNull().default("website"),
    // 2026-Q2 unification fields (mobile emergency-rescue flow + future
    // Paystack invoices). Optional so existing website rows remain valid.
    subServiceId: text("sub_service_id"),
    lat: numeric({ precision: 10, scale: 7 }),
    lng: numeric({ precision: 10, scale: 7 }),
    address: text(),
    priceKobo: bigint("price_kobo", { mode: "number" }),
    providerId: integer("provider_id"),
    providerName: text("provider_name"),
    /**
     * Phase 5 Booking Intelligence — captured service-specific field values
     * (e.g. tire_size, battery_ah) keyed by the booking_fields.key from the
     * services table. Empty object means the booking has no extras.
     */
    bookingFields: jsonb("booking_fields").$type<Record<string, string>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byCreated: index("bookings_created_idx").on(t.createdAt),
    byProvider: index("bookings_provider_idx").on(t.providerId, t.status),
  }),
);

/** Quote requests (created by /quote, may carry base64 photos). */
export const quoteRequests = pgTable(
  "quote_requests",
  {
    id: serial().primaryKey(),
    quoteId: text("quote_id").notNull().unique(),
    userId: text("user_id"),
    name: text().notNull().default(""),
    email: text().notNull().default(""),
    phone: text().notNull().default(""),
    service: text().notNull().default(""),
    vehicle: text().notNull().default(""),
    description: text().notNull().default(""),
    photos: jsonb().$type<string[]>().notNull().default([]),
    photoCount: integer("photo_count").notNull().default(0),
    ip: text().notNull().default(""),
    userAgent: text("user_agent").notNull().default(""),
    status: text().notNull().default("new"),
    adminNotes: text("admin_notes").notNull().default(""),
    source: text().notNull().default("website"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ byCreated: index("quotes_created_idx").on(t.createdAt) }),
);

/** Contact form submissions. */
export const contactMessages = pgTable("contact_messages", {
  id: serial().primaryKey(),
  contactId: text("contact_id").notNull().unique(),
  name: text().notNull().default(""),
  email: text().notNull().default(""),
  phone: text().notNull().default(""),
  topic: text().notNull().default("general"),
  message: text().notNull().default(""),
  ip: text().notNull().default(""),
  userAgent: text("user_agent").notNull().default(""),
  status: text().notNull().default("new"),
  source: text().notNull().default("website"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * 2026-Q2 unification: future-ready tables for the mobile mechanic role.
 * Minimal scaffolding only -- no endpoints wired yet. UI for approving
 * mechanics + dispatching jobs comes in Phase 3.
 */

/** Mechanics are users with role="mechanic" plus location + availability. */
export const mechanics = pgTable(
  "mechanics",
  {
    id: serial().primaryKey(),
    // FK to users.id. We keep it loose (no DB constraint) because Drizzle
    // serial primary keys interact poorly with Netlify Database's pooled
    // connection during migrations; enforced at the application layer.
    userId: integer("user_id").notNull(),
    status: text().notNull().default("pending"), // pending | approved | suspended
    online: boolean().notNull().default(false),
    lat: numeric({ precision: 10, scale: 7 }),
    lng: numeric({ precision: 10, scale: 7 }),
    rating: numeric({ precision: 3, scale: 2 }),
    specialties: jsonb().$type<string[]>().notNull().default([]),
    docs: jsonb().$type<Record<string, string>>().notNull().default({}),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byUser: index("mechanics_user_idx").on(t.userId),
    byStatus: index("mechanics_status_idx").on(t.status, t.online),
  }),
);

/** Dispatched jobs link a booking to a mechanic with lifecycle status. */
export const jobs = pgTable(
  "jobs",
  {
    id: serial().primaryKey(),
    bookingId: integer("booking_id").notNull(),
    mechanicId: integer("mechanic_id").notNull(),
    status: text().notNull().default("offered"), // offered | accepted | declined | en_route | started | completed | cancelled
    offeredAt: timestamp("offered_at", { withTimezone: true }).notNull().defaultNow(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
    pricePaidKobo: bigint("price_paid_kobo", { mode: "number" }),
    notes: text().notNull().default(""),
  },
  (t) => ({
    byMechanic: index("jobs_mechanic_idx").on(t.mechanicId, t.status),
    byBooking: index("jobs_booking_idx").on(t.bookingId),
  }),
);

/**
 * Service catalog (2026-Q2 Phase 5 unification).
 *
 * Single table for both top-level service rows ("Mobile Mechanic", "Towing")
 * AND sub-services ("Oil Change", "Brake Replacement"). Hierarchy via
 * `parent_slug` (null = root / category). This lets us list everything in
 * one query, then nest in code -- avoids a `service_subservices` table while
 * keeping references stable (existing bookings store slug strings, not IDs).
 *
 * Pricing is kobo for Nigerian Naira (matches the FastAPI rescue flow).
 * `null` price = inquire / dynamic (e.g. car rental quoted per-trip).
 */
export const services = pgTable(
  "services",
  {
    id: serial().primaryKey(),
    slug: text().notNull().unique(),
    parentSlug: text("parent_slug"),
    // category groups disjoint root services in the customer UI tabs.
    // For sub-services this is also set to the root's category for fast filtering.
    category: text().notNull().default(""),
    name: text().notNull().default(""),
    /** Short tagline used on category cards in mobile/web grids. */
    shortDescription: text("short_description").notNull().default(""),
    /** Long-form description used on the service-detail screen. */
    description: text().notNull().default(""),
    icon: text().notNull().default(""),
    /** Marketing image URL (CDN / public bucket). Empty string for icon-only. */
    imageUrl: text("image_url").notNull().default(""),
    basePriceKobo: bigint("base_price_kobo", { mode: "number" }),
    marketLowKobo: bigint("market_low_kobo", { mode: "number" }),
    marketHighKobo: bigint("market_high_kobo", { mode: "number" }),
    etaMin: integer("eta_min"),
    /** Weekly rate (kobo) for car-rental subservices. null = N/A. */
    weeklyPriceKobo: bigint("weekly_price_kobo", { mode: "number" }),
    /** Monthly rate (kobo) for car-rental subservices. null = N/A. */
    monthlyPriceKobo: bigint("monthly_price_kobo", { mode: "number" }),
    /** `true` -> "Custom Quote Required" on UI even if price columns are set. */
    customQuote: boolean("custom_quote").notNull().default(false),
    /**
     * Service-specific booking form fields (Phase 5 dynamic forms). Empty
     * array means the booking screen renders only the standard fields.
     * Shape per item:
     *   { key, label, type: "text"|"number"|"select"|"date"|"textarea",
     *     required?: boolean, placeholder?: string, options?: string[] }
     */
    bookingFields: jsonb("booking_fields").$type<unknown[]>().notNull().default([]),
    /**
     * A.2 — Multi-image gallery for the service detail page. Array of plain
     * https URLs (Cloudinary). Empty array = just show imageUrl as the hero.
     */
    galleryImages: jsonb("gallery_images").$type<string[]>().notNull().default([]),
    active: boolean().notNull().default(true),
    position: integer().notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byParent: index("services_parent_idx").on(t.parentSlug, t.position),
    byCategory: index("services_category_idx").on(t.category, t.active),
  }),
);

/**
 * Features included in a sub-service ("Included Services" bullets on the
 * detail screen). Refers to `services.slug` (unique). One service -> N
 * features. Ordered by display_order ascending.
 */
export const serviceFeatures = pgTable(
  "service_features",
  {
    id: serial().primaryKey(),
    serviceSlug: text("service_slug").notNull(),
    featureName: text("feature_name").notNull(),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byService: index("service_features_service_idx").on(t.serviceSlug, t.displayOrder),
  }),
);

/**
 * A.2 — Frequently asked questions per sub-service. Rendered as an accordion
 * on the website's service detail page. Admin-curated.
 */
export const serviceFaqs = pgTable(
  "service_faqs",
  {
    id: serial().primaryKey(),
    serviceSlug: text("service_slug").notNull(),
    question: text().notNull(),
    answer: text().notNull(),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byService: index("service_faqs_service_idx").on(t.serviceSlug, t.displayOrder),
  }),
);

/**
 * A.2 — Customer reviews per sub-service. Self-service: customers submit via
 * the public POST /api/service/:slug/review endpoint after a booking. Admin
 * may moderate (approve / delete) via the admin CMS.
 */
export const serviceReviews = pgTable(
  "service_reviews",
  {
    id: serial().primaryKey(),
    serviceSlug: text("service_slug").notNull(),
    userId: text("user_id"),
    customerName: text("customer_name").notNull().default(""),
    rating: integer().notNull().default(5), // 1..5
    comment: text().notNull().default(""),
    photoUrl: text("photo_url"),
    /** Admin must approve before it shows publicly. */
    approved: boolean().notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byService: index("service_reviews_service_idx").on(t.serviceSlug, t.approved, t.createdAt),
  }),
);


/**
 * D — Admin audit log. Every admin action (CRUD on services, FAQs,
 * reviews, bookings, providers, role changes) appends one row here so we have
 * a forensic trail. Append-only; never modified or deleted in code.
 */
export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: serial().primaryKey(),
    /** users.id of the admin who performed the action. */
    adminUserId: integer("admin_user_id").notNull(),
    /** email at time of action (denormalised for fast log reads). */
    adminEmail: text("admin_email").notNull().default(""),
    /** Short verb identifier, e.g. "services.update", "review.approve". */
    action: text("action").notNull(),
    /** Optional target row id / slug for the action (free-form text). */
    targetId: text("target_id"),
    /** Optional JSON blob describing the diff / payload. */
    meta: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byAdmin: index("admin_audit_admin_idx").on(t.adminUserId, t.createdAt),
    byAction: index("admin_audit_action_idx").on(t.action, t.createdAt),
  }),
);


/**
 * Public account-deletion requests. Filed from the /delete-account form by
 * visitors who may or may not be logged in (Google Play + Apple require the
 * page to be reachable without login). Admin reviews the queue and either
 * approves (which triggers the real delete pipeline) or rejects.
 */
export const accountDeletionRequests = pgTable(
  "account_deletion_requests",
  {
    id: serial().primaryKey(),
    /** Optional users.id if the submitter was signed in. Null for anon. */
    userId: integer("user_id"),
    name: text("name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull().default(""),
    reason: text("reason").notNull().default(""),
    /** pending | approved | rejected | completed */
    status: text("status").notNull().default("pending"),
    /** Free-form admin note captured at approve/reject time. */
    adminNote: text("admin_note").notNull().default(""),
    /** users.id of the admin who resolved this request, if any. */
    resolvedByUserId: integer("resolved_by_user_id"),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    byStatus: index("acct_del_status_idx").on(t.status, t.createdAt),
    byEmail: index("acct_del_email_idx").on(t.email),
  }),
);
