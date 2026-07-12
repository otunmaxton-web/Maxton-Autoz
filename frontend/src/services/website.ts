/**
 * Website API client — the single source of truth for auth + business data.
 *
 * Hits maxtonautoz.com Netlify Functions over HTTPS using Bearer JWT.
 * Handles automatic refresh-token rotation on 401.
 *
 * Mobile app niche features (GPS Matrix mock, Stripe test payments, analytics
 * event tracking) continue to use the legacy FastAPI client in src/api.ts.
 */
import axios, { AxiosError, AxiosInstance, AxiosRequestConfig } from "axios";
import { storage } from "@/src/utils/storage";

// Resolution order:
//   EXPO_PUBLIC_WEBSITE_API   — explicit override (.env)
//   maxtonautoz.com           — production fallback
const WEBSITE_BASE = process.env.EXPO_PUBLIC_WEBSITE_API || "https://maxtonautoz.com";

const ACCESS_KEY = "website_access_token";
const REFRESH_KEY = "website_refresh_token";

/* ───── token storage ───── */

export async function getAccessToken(): Promise<string> {
  return (await storage.secureGet(ACCESS_KEY, "")) as string;
}
export async function getRefreshToken(): Promise<string> {
  return (await storage.secureGet(REFRESH_KEY, "")) as string;
}
export async function setTokens(access: string, refresh: string): Promise<void> {
  await storage.secureSet(ACCESS_KEY, access);
  await storage.secureSet(REFRESH_KEY, refresh);
}
export async function clearTokens(): Promise<void> {
  await storage.secureRemove(ACCESS_KEY);
  await storage.secureRemove(REFRESH_KEY);
}

/* ───── axios instance ───── */

export const websiteApi: AxiosInstance = axios.create({
  baseURL: `${WEBSITE_BASE}/api`,
  timeout: 20_000,
  headers: { "Content-Type": "application/json", Accept: "application/json" },
});

// Attach Bearer on every request.
websiteApi.interceptors.request.use(async (cfg) => {
  const token = await getAccessToken();
  if (token) {
    cfg.headers = cfg.headers || {};
    (cfg.headers as Record<string, string>)["Authorization"] = `Bearer ${token}`;
  }
  return cfg;
});

// Auto-refresh on 401. Single in-flight refresh to avoid stampede.
let _refreshing: Promise<string | null> | null = null;

async function refreshAccess(): Promise<string | null> {
  const refresh = await getRefreshToken();
  if (!refresh) return null;
  if (_refreshing) return _refreshing;
  _refreshing = (async () => {
    try {
      const r = await axios.post(
        `${WEBSITE_BASE}/api/auth/refresh`,
        { refresh_token: refresh },
        { timeout: 15_000, headers: { "Content-Type": "application/json" } },
      );
      const access = r.data?.access_token as string | undefined;
      const newRefresh = (r.data?.refresh_token as string | undefined) || refresh;
      if (!access) return null;
      await setTokens(access, newRefresh);
      return access;
    } catch {
      await clearTokens();
      return null;
    } finally {
      _refreshing = null;
    }
  })();
  return _refreshing;
}

websiteApi.interceptors.response.use(
  (r) => r,
  async (err: AxiosError) => {
    const original = err.config as AxiosRequestConfig & { _retried?: boolean };
    if (err.response?.status === 401 && !original?._retried) {
      const refreshed = await refreshAccess();
      if (refreshed && original) {
        original._retried = true;
        original.headers = original.headers || {};
        (original.headers as Record<string, string>)["Authorization"] = `Bearer ${refreshed}`;
        return websiteApi.request(original);
      }
    }
    return Promise.reject(err);
  },
);

/* ───── shared types (mirror website JWT payload) ───── */

export type WebUser = {
  id: string;
  email: string;
  role: "user" | "admin" | "mechanic" | "dispatcher" | "super_admin";
  name: string;
  phone: string;
  must_change_password: boolean;
  created_at: string;
};

export type AuthResponse = {
  ok: true;
  token_type: "Bearer";
  user: WebUser;
  auth_mode: "bearer";
  access_token: string;
  refresh_token: string;
};

/* ───── endpoint helpers ───── */

export const Auth = {
  async login(email: string, password: string): Promise<AuthResponse> {
    const r = await websiteApi.post<AuthResponse>("/auth/login", { email, password });
    return r.data;
  },
  async register(input: { name: string; email: string; password: string; phone?: string }): Promise<AuthResponse> {
    const r = await websiteApi.post<AuthResponse>("/auth/register", input);
    return r.data;
  },
  async me(): Promise<WebUser> {
    const r = await websiteApi.get<{ ok: boolean; user: WebUser }>("/auth/me");
    return r.data.user;
  },
  async forgotPassword(email: string): Promise<void> {
    await websiteApi.post("/auth/forgot-password", { email });
  },
  async resetPassword(token: string, new_password: string): Promise<void> {
    await websiteApi.post("/auth/reset-password", { token, new_password });
  },
  async changePassword(current_password: string, new_password: string): Promise<void> {
    await websiteApi.post("/auth/change-password", { current_password, new_password });
  },
  /**
   * Permanently delete the authenticated user's account. Required by Apple
   * App Store guideline 5.1.1(v) and Google Play "User data" policy.
   * Caller MUST invoke signOut() after 2xx.
   *
   * A password is required for accounts that have one (bcrypt-hashed on the
   * server). Users who signed in via Google OAuth only can call without it.
   */
  async deleteMe(password?: string): Promise<void> {
    await websiteApi.delete("/users/me", {
      data: password ? { password } : {},
    });
  },
};

export const Vehicles = {
  list: () => websiteApi.get<{ ok: boolean; vehicles: Vehicle[] }>("/vehicles").then((r) => r.data.vehicles),
  create: (v: VehicleInput) => websiteApi.post<{ ok: boolean; vehicle: Vehicle }>("/vehicles", v).then((r) => r.data.vehicle),
  update: (id: string, v: VehicleInput) =>
    websiteApi.put<{ ok: boolean; vehicle: Vehicle }>(`/vehicles?id=${encodeURIComponent(id)}`, v).then((r) => r.data.vehicle),
  remove: (id: string) => websiteApi.delete(`/vehicles?id=${encodeURIComponent(id)}`).then(() => undefined),
};

export const Bookings = {
  mine: () => websiteApi.get<{ ok: boolean; bookings: Booking[] }>("/bookings/mine").then((r) => r.data.bookings),
  // POST /api/booking is the singular service-form booking endpoint (used by the website /book page).
  // Anonymous bookings are allowed; if a Bearer is present the row gets user_id attached automatically.
  // Phase 5: optional `booking_fields` (flat string map) is persisted to the bookings.booking_fields JSONB column.
  create: (b: BookingPayload) =>
    websiteApi.post<{ ok: true; id: string }>("/booking", b).then((r) => r.data),
  /** Customer cancellation. 30% fee applies once a pro is assigned. */
  cancel: (idOrRef: string | number, reason?: string) =>
    websiteApi.post<{ ok: true; cancelled: boolean; fee_kobo: number }>(`/bookings/${idOrRef}/cancel`, { reason: reason || "" }).then((r) => r.data),
  /** Live tracker/timeline for one booking (owner only). */
  track: (idOrRef: string | number) =>
    websiteApi.get<any>(`/bookings/${idOrRef}/track`).then((r) => r.data),
};

/**
 * Full payload accepted by POST /api/booking (Netlify). Mirrors the website
 * /book form schema. Mobile callers should map their auth user + selected
 * vehicle into these fields before calling.
 */
export type BookingPayload = {
  name: string;
  email: string;
  phone: string;
  service: string;
  vehicle_make: string;
  vehicle_model: string;
  vehicle_year: string;
  preferred_date: string;
  preferred_time?: string;
  location: string;
  notes?: string;
  /** Phase 5 Booking Intelligence — service-specific captured field values. */
  booking_fields?: Record<string, string>;
  /** Dispatch extensions (mobile): GPS + price + payment method + slugs. */
  lat?: number;
  lng?: number;
  price_kobo?: number;
  payment_method?: "card" | "transfer";
  service_slug?: string;
  category_slug?: string;
  source?: "mobile" | "website";
};

export const Quotes = {
  mine: () => websiteApi.get<{ ok: boolean; quotes: Quote[] }>("/quotes/mine").then((r) => r.data.quotes),
  create: (q: QuoteInput) =>
    websiteApi.post<{ ok: boolean; quote: Quote }>("/quotes", q).then((r) => r.data.quote),
};

/* ───── mechanic-side helpers (Phase 3) ───── */

export type MechanicProfile = {
  id: string;
  user_id: string;
  status: "pending" | "approved" | "suspended";
  online: boolean;
  lat: number | null;
  lng: number | null;
  rating: number | null;
  specialties: string[];
  docs: Record<string, string>;
  last_seen_at: string | null;
  created_at: string;
  updated_at: string;
};

export type MechanicJob = {
  id: string;
  booking_id: string;
  status: "offered" | "accepted" | "en_route" | "started" | "completed" | "declined" | "cancelled";
  offered_at: string | null;
  accepted_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancel_reason: string | null;
  price_paid_kobo: number | null;
  notes: string;
  booking: null | {
    booking_id: string;
    service: string;
    customer_name: string;
    customer_phone: string;
    location: string;
    address: string | null;
    lat: number | null;
    lng: number | null;
    price_kobo: number | null;
  };
};

export const Mechanics = {
  me: () => websiteApi.get<{ ok: boolean; mechanic: MechanicProfile }>("/mechanics/me").then((r) => r.data.mechanic),
  register: (input: { specialties?: string[]; docs?: Record<string, string> }) =>
    websiteApi.post<{ ok: boolean; mechanic: MechanicProfile }>("/mechanics/register", input).then((r) => r.data.mechanic),
  updateLocation: (input: { lat?: number; lng?: number; online?: boolean }) =>
    websiteApi.post<{ ok: boolean; mechanic: MechanicProfile }>("/mechanics/me/location", input).then((r) => r.data.mechanic),
};

export type JobsEarnings = {
  today_kobo: number;
  week_kobo: number;
  total_kobo: number;
  jobs_completed: number;
  jobs_today: number;
  weekly: { day: string; date: string; amount_kobo: number; count: number }[];
};

export const Jobs = {
  mine: (status?: "active" | "offered" | "accepted" | "started" | "completed" | "declined" | "cancelled") =>
    websiteApi.get<{ ok: boolean; jobs: MechanicJob[] }>(`/jobs/mine${status ? `?status=${status}` : ""}`).then((r) => r.data.jobs),
  action: (job_id: number, action: "accept" | "decline" | "start" | "complete", extra?: { reason?: string; price_paid_kobo?: number }) =>
    websiteApi.post<{ ok: boolean; job: MechanicJob; no_change?: boolean }>("/jobs/action", { job_id, action, ...extra }).then((r) => r.data),
  earnings: () => websiteApi.get<JobsEarnings & { ok: boolean }>("/jobs/earnings").then((r) => r.data),
};

/* ───── service catalog (Phase 5B) ───── */

/** Services that are visible in the catalog but not bookable yet.
 * Server-side enforcement lives in booking.mts (admin-configurable via the
 * `coming_soon_services` site setting); this mirrors the default list. */
export const COMING_SOON_SLUGS = new Set(["car_rental_fleet", "maxton_premium"]);
export const isComingSoon = (slug?: string | null) => !!slug && COMING_SOON_SLUGS.has(slug);

export type ServiceCategory = {
  id: string;
  slug: string;
  category: string;
  name: string;
  short_description: string;
  description: string;
  icon: string;
  image_url: string;
  is_active: boolean;
  display_order: number;
};

export type Subservice = {
  id: string;
  slug: string;
  parent_slug: string;
  category: string;
  name: string;
  short_description: string;
  description: string;
  icon: string;
  image_url: string;
  base_price_kobo: number | null;
  min_price_kobo: number | null;
  max_price_kobo: number | null;
  weekly_price_kobo: number | null;
  monthly_price_kobo: number | null;
  custom_quote: boolean;
  estimated_duration_min: number | null;
  is_active: boolean;
  display_order: number;
  features: string[];
  /** Phase 5 dynamic booking form schema. Empty array = no extra fields. */
  booking_fields?: {
    key: string;
    label: string;
    type: "text" | "number" | "select" | "date" | "textarea";
    required?: boolean;
    placeholder?: string;
    options?: string[];
  }[];
};

export type ServiceDetail = Subservice & {
  parent_name: string;
  /** A.2 — admin-curated frequently asked questions. */
  faqs?: { id: number; question: string; answer: string }[];
  /** A.2 — approved customer reviews. */
  reviews?: {
    id: number;
    name: string;
    rating: number;
    comment: string;
    photo_url: string | null;
    created_at: string;
  }[];
  /** A.2 — pre-computed average across approved reviews (1 decimal). */
  avg_rating?: number;
  /** A.2 — count of approved reviews. */
  review_count?: number;
  /** A.2 — multi-image gallery (Cloudinary URLs). */
  gallery_images?: string[];
  /** Web-parity — sibling sub-services in the same category (up to 4). */
  related?: {
    id: string;
    slug: string;
    name: string;
    short_description: string;
    icon: string;
    image_url: string;
    base_price_kobo: number | null;
    estimated_duration_min: number | null;
    custom_quote: boolean;
  }[];
};

// ─── Hierarchy cache ───────────────────────────────────────────────────
// Several Netlify deploys (and CDN-cached redirects) drop the slug param
// captured by `/api/services/:slug` and `/api/service/:slug`, causing the
// function to return the first seeded category (mobile_mechanic) regardless
// of what was requested. Until the redirect fix is published, we work
// around it by ALWAYS resolving categories + sub-services from the full
// hierarchy endpoint (`/api/services?mode=v2`) which never has that bug.
//
// We cache the hierarchy for 60s to avoid hammering the API.
type CategoryWithSubs = ServiceCategory & { subservices?: Subservice[] };
let _hierarchyCache: { ts: number; data: CategoryWithSubs[] } | null = null;
const HIERARCHY_TTL_MS = 60_000;

async function fetchHierarchy(): Promise<CategoryWithSubs[]> {
  const now = Date.now();
  if (_hierarchyCache && now - _hierarchyCache.ts < HIERARCHY_TTL_MS) {
    return _hierarchyCache.data;
  }
  const r = await websiteApi.get<{ ok: boolean; services?: CategoryWithSubs[] }>("/services", {
    params: { mode: "v2" },
  });
  const data = r.data.services || [];
  _hierarchyCache = { ts: now, data };
  return data;
}

/** Invalidate the cache (call after admin seeds the catalog or on manual refresh). */
export function invalidateCatalogCache(): void {
  _hierarchyCache = null;
}

export const Catalog = {
  /**
   * Returns the active top-level categories. Resolved from the cached
   * hierarchy so the response is always consistent with `category()` and
   * `service()` lookups below.
   */
  categories: async (): Promise<ServiceCategory[]> => {
    const tree = await fetchHierarchy();
    // Strip subservices for the categories list (they're available via
    // `category(slug)` when needed).
    return tree.map((c) => {
      const { subservices: _subs, ...rest } = c;
      void _subs;
      return rest as ServiceCategory;
    });
  },

  /**
   * Returns a category + its sub-services. Resolved from the cached
   * hierarchy so we don't depend on the broken `/api/services/:slug` route.
   */
  category: async (slug: string) => {
    const tree = await fetchHierarchy();
    const target = (slug || "").toLowerCase();
    const hit = tree.find((c) => (c.slug || "").toLowerCase() === target);
    if (!hit) {
      return {
        ok: false,
        category: null as unknown as ServiceCategory,
        subservices: [] as Subservice[],
      };
    }
    const { subservices, ...catFields } = hit;
    return {
      ok: true,
      category: catFields as ServiceCategory,
      subservices: subservices || [],
    };
  },

  /**
   * Returns a single sub-service detail. Searches the cached hierarchy by
   * slug or id — robust to the production redirect bug on
   * `/api/service/:slug`.
   */
  service: async (idOrSlug: string): Promise<ServiceDetail> => {
    const needle = (idOrSlug || "").toLowerCase();
    const tree = await fetchHierarchy();
    for (const c of tree) {
      const subs = (c.subservices || []) as (Subservice & { id?: string })[];
      const match = subs.find(
        (s) => (s.slug || "").toLowerCase() === needle || String(s.id || "").toLowerCase() === needle,
      );
      if (match) {
        // Synthesize a ServiceDetail. The hierarchy endpoint already returns
        // the full sub including features + booking_fields.
        return {
          ...(match as unknown as ServiceDetail),
          category: c.slug,
          parent_slug: c.slug,
        };
      }
    }
    // Last-resort: try the legacy singular endpoint (in case the redirect
    // bug gets fixed in production by the time the user hits this).
    const r = await websiteApi.get<{
      ok: boolean;
      service?: ServiceDetail;
      services?: ServiceDetail[];
    }>(`/service/${encodeURIComponent(idOrSlug)}`);
    if (r.data.service) return r.data.service;
    const first = Array.isArray(r.data.services) ? r.data.services[0] : null;
    if (first) return first;
    throw new Error("service_not_found");
  },
};

/* ───── shared business types ───── */

export type Vehicle = {
  id: string; make: string; model: string; year: string; plate: string;
  color: string; notes: string; created_at: string; updated_at: string;
  /** Numeric mirror of `year` (added Phase 2.5). */
  year_int: number | null;
  /** Default price (kobo) hint for emergency-rescue flow. */
  kobo_price_default: number | null;
  /** Legacy FastAPI vehicle ID, present only on bridged rows. */
  legacy_fastapi_id: number | null;
};
export type VehicleInput = Omit<Vehicle, "id" | "created_at" | "updated_at" | "year_int" | "kobo_price_default" | "legacy_fastapi_id"> & {
  /** Optional bridge for cutover from FastAPI. */
  legacy_fastapi_id?: number;
  /** Optional default price (kobo). */
  kobo_price_default?: number;
};

export type Booking = {
  id: string; service: string; vehicle: string; preferred_date: string;
  preferred_time: string; location: string; notes: string; status: string;
  created_at: string; is_owned: boolean;
  numeric_id?: number;
  price_kobo?: number | null;
  provider_name?: string | null;
  payment_method?: string;
  cancelled_at?: string | null;
  cancellation_reason?: string;
  cancellation_fee_kobo?: number | null;
};
export type BookingInput = Omit<Booking, "id" | "status" | "created_at" | "is_owned">;


/* ═══════════════════════════════════════════════════════════════
 * Professional ("I'm A Pro") API — /api/pro/*
 * ═══════════════════════════════════════════════════════════════ */

export type ProSummary = {
  ok: boolean;
  pro: {
    mechanic_id: number; user_id: number; name: string; email: string; phone: string;
    status: "pending" | "approved" | "rejected" | "suspended";
    online: boolean; lat: string | null; lng: string | null;
    specialties: string[]; last_seen_at: string | null;
  };
  profile: any;
  wallet: { available_kobo: number; pending_kobo: number; lifetime_kobo: number; tips_kobo: number } | null;
  documents: Array<{ id: number; doc_type: string; status: string; review_note: string; uploaded_at: string }>;
  stats: {
    jobs_completed: number; jobs_offered: number; jobs_accepted: number;
    jobs_declined: number; jobs_cancelled: number;
    avg_rating: number; rating_count: number; acceptance_rate: number;
  };
};

export type ProJob = {
  job_id: number; booking_id: number; status: string;
  offered_at: string; accepted_at: string | null; started_at: string | null; completed_at: string | null;
  price_paid_kobo: number | null; notes: string;
  customer_name: string; customer_phone: string;
  service: string; vehicle_make: string; vehicle_model: string; vehicle_year: string;
  lat: string | null; lng: string | null; address: string | null; location: string; booking_notes: string;
  price_kobo: number | null; expected_payout_kobo: number; platform_fee_kobo: number;
};

export type ProAvailableOffer = {
  booking_id: number;
  booking_ref: string;
  customer_name: string;
  customer_phone: string;
  service: string;
  vehicle: string;
  location: string;
  address: string | null;
  lat: number | null; lng: number | null;
  notes: string;
  preferred_date: string;
  preferred_time: string;
  booking_fields: Record<string, string>;
  price_kobo: number | null;
  expected_payout_kobo: number | null;
  platform_fee_kobo: number | null;
  distance_km: number | null;
  /** Broadcast round metadata (Uber-style rebroadcast + radius expansion). */
  round: number;
  radius_km: number;
  window_seconds: number;
  expires_in_seconds: number;
  created_at: string | null;
};

export const Pro = {
  async me(): Promise<ProSummary> {
    const r = await websiteApi.get<ProSummary>("/pro/me");
    return r.data;
  },
  async saveOnboarding(patch: Record<string, any>): Promise<void> {
    await websiteApi.post("/pro/onboarding", patch);
  },
  async uploadDocument(docType: string, dataUrl: string): Promise<{ document_id: number }> {
    const r = await websiteApi.post<{ ok: true; document_id: number }>("/pro/documents", { doc_type: docType, data_url: dataUrl });
    return { document_id: r.data.document_id };
  },
  async setAvailability(online: boolean, lat?: number, lng?: number): Promise<void> {
    await websiteApi.post("/pro/availability", { online, lat, lng });
  },
  async jobs(status?: string): Promise<ProJob[]> {
    const r = await websiteApi.get<{ ok: true; jobs: ProJob[] }>("/pro/jobs", { params: status ? { status } : {} });
    return r.data.jobs;
  },
  async availableJobs(): Promise<{ offers: ProAvailableOffer[]; reason?: string; online: boolean; status: string }> {
    const r = await websiteApi.get<{ ok: true; offers: ProAvailableOffer[]; reason?: string; pro?: { online: boolean; status: string } }>("/pro/jobs/available");
    return {
      offers: r.data.offers || [],
      reason: r.data.reason,
      online: !!r.data.pro?.online,
      status: r.data.pro?.status || "",
    };
  },
  async claimJob(bookingId: number): Promise<{ job_id: number; booking_id: number; status: string; accepted_at: string }> {
    const r = await websiteApi.post<{ ok: true; job_id: number; booking_id: number; status: string; accepted_at: string }>("/pro/jobs/claim", { booking_id: bookingId });
    return { job_id: r.data.job_id, booking_id: r.data.booking_id, status: r.data.status, accepted_at: r.data.accepted_at };
  },
  async jobAction(jobId: number, action: "accept" | "decline" | "en_route" | "arrived" | "start" | "complete" | "cancel", reason?: string): Promise<{ status: string }> {
    const r = await websiteApi.post<{ ok: true; status: string }>(`/pro/jobs/${jobId}/action`, { action, reason });
    return { status: r.data.status };
  },
  async earnings(period: "today" | "week" | "month" | "lifetime" = "today"): Promise<{ total_kobo: number; txns: any[]; daily: Record<string, number> }> {
    const r = await websiteApi.get<{ ok: true; total_kobo: number; txns: any[]; daily: Record<string, number> }>("/pro/earnings", { params: { period } });
    return { total_kobo: r.data.total_kobo, txns: r.data.txns, daily: r.data.daily };
  },
  async wallet(): Promise<{ wallet: any; txns: any[] }> {
    const r = await websiteApi.get<{ ok: true; wallet: any; txns: any[] }>("/pro/wallet");
    return { wallet: r.data.wallet, txns: r.data.txns };
  },
  async requestCashout(amountKobo: number): Promise<{ withdrawal_id: number; fee_kobo: number }> {
    const r = await websiteApi.post<{ ok: true; withdrawal_id: number; fee_kobo: number; amount_kobo: number }>("/pro/withdrawals", { amount_kobo: amountKobo });
    return { withdrawal_id: r.data.withdrawal_id, fee_kobo: r.data.fee_kobo };
  },
  async withdrawals(): Promise<any[]> {
    const r = await websiteApi.get<{ ok: true; withdrawals: any[] }>("/pro/withdrawals");
    return r.data.withdrawals;
  },
  async trackBooking(bookingId: string | number, email?: string): Promise<any> {
    const r = await websiteApi.get<any>(`/bookings/${bookingId}/track`, { params: email ? { email } : {} });
    return r.data;
  },
  async rateBooking(bookingId: string | number, stars: number, review?: string): Promise<void> {
    await websiteApi.post(`/bookings/${bookingId}/rate`, { stars, review: review || "" });
  },

  /* ─── Session B.1: Schedule / Messages / Settings ─── */
  async getSchedule(): Promise<Array<{ id: number; day_of_week: number; start_min: number; end_min: number; active: boolean }>> {
    const r = await websiteApi.get<{ ok: true; schedule: any[] }>("/pro/schedule");
    return r.data.schedule;
  },
  async saveSchedule(schedule: Array<{ day_of_week: number; start_min: number; end_min: number; active: boolean }>): Promise<any[]> {
    const r = await websiteApi.put<{ ok: true; schedule: any[] }>("/pro/schedule", { schedule });
    return r.data.schedule;
  },
  async getBlockedDates(): Promise<Array<{ id: number; blocked_date: string; reason: string }>> {
    const r = await websiteApi.get<{ ok: true; blocked: any[] }>("/pro/blocked-dates");
    return r.data.blocked;
  },
  async blockDate(blocked_date: string, reason?: string): Promise<void> {
    await websiteApi.post("/pro/blocked-dates", { blocked_date, reason: reason || "" });
  },
  async unblockDate(id: number): Promise<void> {
    await websiteApi.delete(`/pro/blocked-dates?id=${id}`);
  },
  async messageThreads(): Promise<Array<{ other_user_id: number; other_name: string; other_email: string; last_body: string; last_at: string; unread: number }>> {
    const r = await websiteApi.get<{ ok: true; threads: any[] }>("/pro/messages/threads");
    return r.data.threads;
  },
  async messages(other: number): Promise<Array<{ id: number; booking_id: number | null; from_user_id: number; to_user_id: number; body: string; image_url: string | null; created_at: string; read_at: string | null }>> {
    const r = await websiteApi.get<{ ok: true; messages: any[] }>(`/pro/messages?other=${other}`);
    return r.data.messages;
  },
  async sendMessage(to_user_id: number, body: string, opts?: { image_url?: string; booking_id?: number }): Promise<any> {
    const r = await websiteApi.post<{ ok: true; message: any }>("/pro/messages", { to_user_id, body, ...opts });
    return r.data.message;
  },
  async getSettings(): Promise<{ profile: any; pro: any }> {
    const r = await websiteApi.get<{ ok: true; profile: any; pro: any }>("/pro/settings");
    return { profile: r.data.profile, pro: r.data.pro };
  },
  async saveSettings(patch: {
    bank_name?: string; account_number?: string; account_name?: string;
    specialties?: string[];
    notify_new_jobs?: boolean; notify_messages?: boolean; notify_payouts?: boolean;
    auto_accept?: boolean;
  }): Promise<any> {
    const r = await websiteApi.put<{ ok: true; profile: any }>("/pro/settings", patch);
    return r.data.profile;
  },

  /* ─── Session B.2c hotfix: KYC documents (mobile verification screen) ─── */
  async listDocuments(): Promise<{ documents: any[]; verification_status: string; verification_reason: string }> {
    const r = await websiteApi.get<{ ok: true; documents: any[]; verification_status: string; verification_reason: string }>("/pro/documents");
    return { documents: r.data.documents, verification_status: r.data.verification_status, verification_reason: r.data.verification_reason };
  },
  async uploadDocument(payload: { doc_type: string; image_base64: string; doc_number?: string; expires_at?: string }): Promise<{ document_id: number }> {
    const r = await websiteApi.post<{ ok: true; document_id: number }>("/pro/documents", payload);
    return { document_id: r.data.document_id };
  },
};

export function kobo(n: number | null | undefined): string {
  return `₦${((Number(n || 0)) / 100).toLocaleString("en-NG", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export type Quote = {
  id: string; service: string; vehicle: string; description: string;
  photo_count: number; status: string; created_at: string; is_owned: boolean;
};
export type QuoteInput = Omit<Quote, "id" | "status" | "created_at" | "is_owned" | "photo_count">;
