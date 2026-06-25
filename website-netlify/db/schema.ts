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
import { pgTable, serial, text, integer, boolean, jsonb, timestamp, index } from "drizzle-orm/pg-core";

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
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ byOwner: index("vehicles_owner_idx").on(t.userId, t.createdAt) }),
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
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({ byCreated: index("bookings_created_idx").on(t.createdAt) }),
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
