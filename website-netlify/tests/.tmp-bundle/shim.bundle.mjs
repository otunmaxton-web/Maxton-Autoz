var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// netlify/functions/lib/auth.ts
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { and, eq, sql } from "drizzle-orm";

// db/index.ts
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";

// db/schema.ts
var schema_exports = {};
__export(schema_exports, {
  accountDeletionRequests: () => accountDeletionRequests,
  adminAuditLog: () => adminAuditLog,
  adminLogins: () => adminLogins,
  authAttempts: () => authAttempts,
  bookings: () => bookings,
  contactMessages: () => contactMessages,
  jobs: () => jobs,
  mechanics: () => mechanics,
  professionalDocuments: () => professionalDocuments,
  professionalProfiles: () => professionalProfiles,
  professionalRatings: () => professionalRatings,
  professionalTransactions: () => professionalTransactions,
  professionalWallets: () => professionalWallets,
  professionalWithdrawals: () => professionalWithdrawals,
  quoteRequests: () => quoteRequests,
  serviceFaqs: () => serviceFaqs,
  serviceFeatures: () => serviceFeatures,
  serviceReviews: () => serviceReviews,
  services: () => services,
  users: () => users,
  vehicles: () => vehicles
});
import { pgTable, serial, text, integer, bigint, boolean, jsonb, numeric, timestamp, index } from "drizzle-orm/pg-core";
var users = pgTable(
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
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  }
);
var authAttempts = pgTable("auth_attempts", {
  key: text().primaryKey(),
  count: integer().notNull().default(0),
  windowStart: timestamp("window_start", { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
});
var adminLogins = pgTable("admin_logins", {
  id: serial().primaryKey(),
  userId: text("user_id"),
  email: text(),
  name: text(),
  role: text(),
  ip: text(),
  userAgent: text("user_agent"),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow()
});
var vehicles = pgTable(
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
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    byOwner: index("vehicles_owner_idx").on(t.userId, t.createdAt),
    byLegacy: index("vehicles_legacy_idx").on(t.legacyFastapiId)
  })
);
var bookings = pgTable(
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
    bookingFields: jsonb("booking_fields").$type().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    byCreated: index("bookings_created_idx").on(t.createdAt),
    byProvider: index("bookings_provider_idx").on(t.providerId, t.status)
  })
);
var quoteRequests = pgTable(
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
    photos: jsonb().$type().notNull().default([]),
    photoCount: integer("photo_count").notNull().default(0),
    ip: text().notNull().default(""),
    userAgent: text("user_agent").notNull().default(""),
    status: text().notNull().default("new"),
    adminNotes: text("admin_notes").notNull().default(""),
    source: text().notNull().default("website"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({ byCreated: index("quotes_created_idx").on(t.createdAt) })
);
var contactMessages = pgTable("contact_messages", {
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
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
});
var mechanics = pgTable(
  "mechanics",
  {
    id: serial().primaryKey(),
    // FK to users.id. We keep it loose (no DB constraint) because Drizzle
    // serial primary keys interact poorly with Netlify Database's pooled
    // connection during migrations; enforced at the application layer.
    userId: integer("user_id").notNull(),
    status: text().notNull().default("pending"),
    // pending | approved | suspended
    online: boolean().notNull().default(false),
    lat: numeric({ precision: 10, scale: 7 }),
    lng: numeric({ precision: 10, scale: 7 }),
    rating: numeric({ precision: 3, scale: 2 }),
    specialties: jsonb().$type().notNull().default([]),
    docs: jsonb().$type().notNull().default({}),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    byUser: index("mechanics_user_idx").on(t.userId),
    byStatus: index("mechanics_status_idx").on(t.status, t.online)
  })
);
var jobs = pgTable(
  "jobs",
  {
    id: serial().primaryKey(),
    bookingId: integer("booking_id").notNull(),
    mechanicId: integer("mechanic_id").notNull(),
    status: text().notNull().default("offered"),
    // offered | accepted | declined | en_route | started | completed | cancelled
    offeredAt: timestamp("offered_at", { withTimezone: true }).notNull().defaultNow(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelReason: text("cancel_reason"),
    pricePaidKobo: bigint("price_paid_kobo", { mode: "number" }),
    notes: text().notNull().default("")
  },
  (t) => ({
    byMechanic: index("jobs_mechanic_idx").on(t.mechanicId, t.status),
    byBooking: index("jobs_booking_idx").on(t.bookingId)
  })
);
var services = pgTable(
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
    bookingFields: jsonb("booking_fields").$type().notNull().default([]),
    /**
     * A.2 — Multi-image gallery for the service detail page. Array of plain
     * https URLs (Cloudinary). Empty array = just show imageUrl as the hero.
     */
    galleryImages: jsonb("gallery_images").$type().notNull().default([]),
    active: boolean().notNull().default(true),
    position: integer().notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    byParent: index("services_parent_idx").on(t.parentSlug, t.position),
    byCategory: index("services_category_idx").on(t.category, t.active)
  })
);
var serviceFeatures = pgTable(
  "service_features",
  {
    id: serial().primaryKey(),
    serviceSlug: text("service_slug").notNull(),
    featureName: text("feature_name").notNull(),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    byService: index("service_features_service_idx").on(t.serviceSlug, t.displayOrder)
  })
);
var serviceFaqs = pgTable(
  "service_faqs",
  {
    id: serial().primaryKey(),
    serviceSlug: text("service_slug").notNull(),
    question: text().notNull(),
    answer: text().notNull(),
    displayOrder: integer("display_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    byService: index("service_faqs_service_idx").on(t.serviceSlug, t.displayOrder)
  })
);
var serviceReviews = pgTable(
  "service_reviews",
  {
    id: serial().primaryKey(),
    serviceSlug: text("service_slug").notNull(),
    userId: text("user_id"),
    customerName: text("customer_name").notNull().default(""),
    rating: integer().notNull().default(5),
    // 1..5
    comment: text().notNull().default(""),
    photoUrl: text("photo_url"),
    /** Admin must approve before it shows publicly. */
    approved: boolean().notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    byService: index("service_reviews_service_idx").on(t.serviceSlug, t.approved, t.createdAt)
  })
);
var adminAuditLog = pgTable(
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
    meta: jsonb().$type().notNull().default({}),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    byAdmin: index("admin_audit_admin_idx").on(t.adminUserId, t.createdAt),
    byAction: index("admin_audit_action_idx").on(t.action, t.createdAt)
  })
);
var accountDeletionRequests = pgTable(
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
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    byStatus: index("acct_del_status_idx").on(t.status, t.createdAt),
    byEmail: index("acct_del_email_idx").on(t.email)
  })
);
var professionalWallets = pgTable(
  "professional_wallets",
  {
    id: serial().primaryKey(),
    mechanicId: integer("mechanic_id").notNull().unique(),
    /** Withdrawable now. */
    availableKobo: bigint("available_kobo", { mode: "number" }).notNull().default(0),
    /** In escrow (job accepted, not yet completed). */
    pendingKobo: bigint("pending_kobo", { mode: "number" }).notNull().default(0),
    /** Never decreases. Includes tips. */
    lifetimeKobo: bigint("lifetime_kobo", { mode: "number" }).notNull().default(0),
    tipsKobo: bigint("tips_kobo", { mode: "number" }).notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  }
);
var professionalTransactions = pgTable(
  "professional_transactions",
  {
    id: serial().primaryKey(),
    mechanicId: integer("mechanic_id").notNull(),
    jobId: integer("job_id"),
    /** payout | tip | bonus | adjustment | withdrawal | reversal */
    type: text().notNull(),
    amountKobo: bigint("amount_kobo", { mode: "number" }).notNull(),
    description: text().notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    byMechanic: index("pro_txn_mechanic_idx").on(t.mechanicId, t.createdAt)
  })
);
var professionalDocuments = pgTable(
  "professional_documents",
  {
    id: serial().primaryKey(),
    mechanicId: integer("mechanic_id").notNull(),
    /** nin | drivers_license | proof_of_address | passport_photo | professional_id */
    docType: text("doc_type").notNull(),
    /** Base64 data URL OR external URL (Cloudinary etc.) when Phase 2b lands. */
    dataUrl: text("data_url").notNull().default(""),
    /** pending | approved | rejected */
    status: text().notNull().default("pending"),
    reviewNote: text("review_note").notNull().default(""),
    reviewedByUserId: integer("reviewed_by_user_id"),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true })
  },
  (t) => ({
    byMechanic: index("pro_docs_mechanic_idx").on(t.mechanicId, t.docType),
    byStatus: index("pro_docs_status_idx").on(t.status)
  })
);
var professionalRatings = pgTable(
  "professional_ratings",
  {
    id: serial().primaryKey(),
    mechanicId: integer("mechanic_id").notNull(),
    jobId: integer("job_id").notNull(),
    customerUserId: integer("customer_user_id"),
    stars: integer().notNull(),
    review: text().notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow()
  },
  (t) => ({
    byMechanic: index("pro_ratings_mechanic_idx").on(t.mechanicId, t.createdAt),
    byJob: index("pro_ratings_job_idx").on(t.jobId)
  })
);
var professionalWithdrawals = pgTable(
  "professional_withdrawals",
  {
    id: serial().primaryKey(),
    mechanicId: integer("mechanic_id").notNull(),
    amountKobo: bigint("amount_kobo", { mode: "number" }).notNull(),
    feeKobo: bigint("fee_kobo", { mode: "number" }).notNull().default(0),
    /** paystack | flutterwave | bank_transfer */
    method: text().notNull().default("bank_transfer"),
    /** Snapshot of the pro's bank details at request time. */
    bankName: text("bank_name").notNull().default(""),
    accountNumber: text("account_number").notNull().default(""),
    accountName: text("account_name").notNull().default(""),
    status: text().notNull().default("pending"),
    adminNote: text("admin_note").notNull().default(""),
    resolvedByUserId: integer("resolved_by_user_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true })
  },
  (t) => ({
    byMechanic: index("pro_withdrawal_mechanic_idx").on(t.mechanicId, t.createdAt),
    byStatus: index("pro_withdrawal_status_idx").on(t.status, t.createdAt)
  })
);
var professionalProfiles = pgTable(
  "professional_profiles",
  {
    id: serial().primaryKey(),
    mechanicId: integer("mechanic_id").notNull().unique(),
    address: text().notNull().default(""),
    city: text().notNull().default(""),
    state: text().notNull().default(""),
    /** mobile_mechanic | tow_operator | battery | lockout | fuel | inspection */
    category: text().notNull().default(""),
    bankName: text("bank_name").notNull().default(""),
    accountNumber: text("account_number").notNull().default(""),
    accountName: text("account_name").notNull().default(""),
    emergencyContactName: text("emergency_contact_name").notNull().default(""),
    emergencyContactPhone: text("emergency_contact_phone").notNull().default(""),
    /** step 1..6, 0 = not-started, 6 = complete-and-submitted-for-review */
    onboardingStep: integer("onboarding_step").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow()
  }
);

// db/index.ts
var _client = null;
var _pool = null;
var VALID_PG_URL = /^postgres(ql)?:\/\/[^@\s/]+@[^\s/]+/i;
var DB_URL_ENV_NAMES = [
  "NETLIFY_DATABASE_URL",
  "NETLIFY_DATABASE_URL_UNPOOLED",
  "NETLIFY_DB_URL",
  "POSTGRES_URL",
  "PG_CONNECTION_STRING",
  "DATABASE_URL"
];
function readRuntimeEnv(name) {
  const netlifyEnv = globalThis.Netlify?.env;
  const fromNetlify = typeof netlifyEnv?.get === "function" ? netlifyEnv.get(name) : void 0;
  return (fromNetlify ?? process.env[name])?.trim();
}
function probeDbEnv() {
  const netlifyEnv = globalThis.Netlify?.env;
  return DB_URL_ENV_NAMES.map((name) => {
    const fromNetlify = typeof netlifyEnv?.get === "function" ? netlifyEnv.get(name) : void 0;
    const fromProcess = process.env[name];
    const raw = (fromNetlify ?? fromProcess)?.trim() ?? "";
    let host = null;
    if (raw) {
      try {
        host = new URL(raw).host || null;
      } catch {
      }
    }
    return {
      name,
      present: !!raw,
      valid: VALID_PG_URL.test(raw),
      source: fromNetlify ? "Netlify.env" : fromProcess ? "process.env" : null,
      host,
      length: raw.length
    };
  });
}
function selectedDbEnv() {
  const probes = probeDbEnv();
  const winner = probes.find((p) => p.valid) ?? probes.find((p) => p.present);
  if (!winner) return null;
  const raw = readRuntimeEnv(winner.name) ?? "";
  let host = null;
  let database = null;
  try {
    const u = new URL(raw);
    host = u.host || null;
    database = (u.pathname || "/").replace(/^\//, "") || null;
  } catch {
  }
  return { name: winner.name, host, database };
}
function resolveDatabaseUrl() {
  const candidates = DB_URL_ENV_NAMES.map(readRuntimeEnv).filter((v) => !!v);
  const valid = candidates.find((v) => VALID_PG_URL.test(v));
  if (valid) return valid;
  return candidates[0] ?? "";
}
function getClient() {
  if (_client) return _client;
  const connectionString = resolveDatabaseUrl();
  if (!connectionString) {
    const probe = probeDbEnv().map((p) => `${p.name}=${p.present ? "SET" : "absent"}`).join(", ");
    throw new Error(
      `Missing env var: any of ${DB_URL_ENV_NAMES.join(", ")}. Probe at runtime -> [${probe}]. Provision a Netlify Database (Netlify Dashboard \u2192 Site \u2192 Database) and ensure the connection string is set in Site configuration -> Environment variables.`
    );
  }
  const sel = selectedDbEnv();
  console.log(`[auth-db] selected env=${sel?.name} host=${sel?.host} database=${sel?.database} length=${connectionString.length}`);
  _pool = new pg.Pool({
    connectionString,
    ssl: /\bsslmode=require\b/i.test(connectionString) ? { rejectUnauthorized: false } : void 0,
    // Conservative defaults tuned for Netlify classic Lambda (concurrent invocations
    // share a single pool per cold-start). 5 connections covers typical bursts;
    // most Neon free tiers cap at 50 concurrent connections.
    max: 5,
    idleTimeoutMillis: 3e4,
    connectionTimeoutMillis: 1e4,
    // Server-side statement timeout: kill any query running >8s. Prevents a
    // runaway query from holding the connection past the Lambda's 10s budget.
    statement_timeout: 8e3,
    query_timeout: 8e3
  });
  _pool.on("error", (err) => console.error("[auth-db] pool error:", err));
  _client = drizzle({ client: _pool, schema: schema_exports });
  return _client;
}
var db = new Proxy({}, {
  get(_t, prop) {
    const client = getClient();
    const value = client[prop];
    return typeof value === "function" ? value.bind(client) : value;
  }
});

// netlify/functions/lib/auth.ts
var te = new TextEncoder();
function envAny(names, fallback) {
  for (const n of names) {
    const v = process.env[n];
    if (v) return v;
  }
  if (fallback) return fallback;
  throw new Error(`Missing env var: any of ${names.join(", ")}`);
}
function authSecret() {
  return envAny(["JWT_SECRET", "AUTH_SECRET", "NEXTAUTH_SECRET"]);
}
var CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PATCH, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, x-auth-mode, x-seed-secret"
};
async function signJwt(secret, payload, expSeconds) {
  return new SignJWT(payload).setProtectedHeader({ alg: "HS256" }).setIssuedAt(Math.floor(Date.now() / 1e3)).setExpirationTime(expSeconds).sign(te.encode(secret));
}
async function issueAccessToken(u) {
  const ttl = Number(process.env.JWT_ACCESS_TTL_SECONDS ?? "900");
  return signJwt(
    authSecret(),
    { typ: "access", sub: String(u.id), email: u.email, role: u.role, name: u.name ?? "", phone: u.phone ?? "" },
    Math.floor(Date.now() / 1e3) + ttl
  );
}

// netlify/functions/lib/logger.ts
var SENSITIVE_KEY_RE = /(pass(word)?|secret|token|cookie|authorization|connection|database_url|db_url|api[_-]?key)/i;
var SENSITIVE_VALUE_RES = [
  /postgres(?:ql)?:\/\/[^@\s]+@/gi,
  // postgres credentials
  /Bearer\s+[A-Za-z0-9._\-+/=]{20,}/g,
  // Bearer tokens
  /eyJ[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+\.[A-Za-z0-9_\-]+/g
  // JWT-shaped
];
function redactString(s) {
  let out = s;
  for (const re of SENSITIVE_VALUE_RES) out = out.replace(re, "[REDACTED]");
  return out;
}
function redact(input) {
  if (input == null) return input;
  if (typeof input === "string") return redactString(input);
  if (Array.isArray(input)) return input.map(redact);
  if (typeof input === "object") {
    const out = {};
    for (const [k, v] of Object.entries(input)) {
      if (SENSITIVE_KEY_RE.test(k)) out[k] = "[REDACTED]";
      else out[k] = redact(v);
    }
    return out;
  }
  return input;
}
function reqId(event) {
  if (!event) return void 0;
  const headers = event.headers || {};
  const id = headers["x-nf-request-id"] || headers["x-request-id"] || headers["traceparent"];
  return id ? String(id).slice(0, 80) : void 0;
}
function emit(level, msg, ctx) {
  const line = {
    ts: (/* @__PURE__ */ new Date()).toISOString(),
    level,
    msg
  };
  if (ctx?.event) line.req_id = reqId(ctx.event);
  if (ctx) {
    for (const [k, v] of Object.entries(ctx)) {
      if (k === "event") continue;
      line[k] = redact(v);
    }
  }
  const json = JSON.stringify(line);
  if (level === "error") console.error(json);
  else if (level === "warn") console.warn(json);
  else console.log(json);
}
var log = {
  debug: (msg, ctx) => {
    if (process.env.LOG_LEVEL === "debug") emit("debug", msg, ctx);
  },
  info: (msg, ctx) => emit("info", msg, ctx),
  warn: (msg, ctx) => emit("warn", msg, ctx),
  error: (msg, ctx) => emit("error", msg, ctx)
};

// netlify/functions/lib/wrap.ts
function errorText(err) {
  const parts = [];
  let cur = err;
  let depth = 0;
  while (cur && depth < 6) {
    const e = cur;
    if (e.message) parts.push(e.message);
    if (e.code) parts.push(String(e.code));
    cur = e.cause;
    depth += 1;
  }
  return parts.join(" | ") || String(err);
}
function classify(err) {
  const msg = errorText(err);
  if (/^Missing env var:/.test(msg)) {
    return { status: 503, error: "service_misconfigured", detail: msg };
  }
  if (/ECONNREFUSED|ENOTFOUND|ETIMEDOUT|Connection terminated|too many connections|server selection timed out/i.test(msg)) {
    return { status: 503, error: "database_unavailable", detail: msg };
  }
  if (/duplicate key value|23505/.test(msg)) {
    return { status: 409, error: "duplicate" };
  }
  if (/permission denied|42501|read-only|cannot execute .* in a read-only/i.test(msg)) {
    return { status: 503, error: "database_unavailable", detail: msg };
  }
  return { status: 500, error: "internal_error", detail: msg.slice(0, 600) };
}
function wrapHandler(inner2) {
  return async (event, ctx) => {
    try {
      const res = await inner2(event, ctx, () => void 0);
      return res ?? { statusCode: 204, headers: CORS, body: "" };
    } catch (err) {
      const c = classify(err);
      log.error(`uncaught ${c.error}`, { event, error: redact(c.detail || String(err)) });
      const body = { ok: false, error: c.error };
      const isProd = process.env.NODE_ENV === "production" || process.env.NETLIFY && process.env.NODE_ENV !== "development";
      if (c.detail) {
        const exposeAlways = c.error === "service_misconfigured" || c.error === "database_unavailable";
        if (exposeAlways || !isProd) {
          body.detail = c.detail;
        }
      }
      const res = {
        statusCode: c.status,
        headers: { "Content-Type": "application/json", ...CORS },
        body: JSON.stringify(body)
      };
      return res;
    }
  };
}

// tests/.tmp-bundle/shim.ts
var inner = async () => {
  await issueAccessToken({ id: 1, email: "x@y.com", role: "user" });
  return { statusCode: 200, body: "{}" };
};
var handler = wrapHandler(inner);
export {
  handler
};
