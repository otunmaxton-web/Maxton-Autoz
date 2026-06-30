# MongoDB Audit — 2026-06-30

## Executive summary

The Maxton Autoz platform runs **two backends in parallel**:

1. **Netlify Functions + PostgreSQL (Drizzle ORM)** — canonical for: service catalog
   (categories, sub-services, features, FAQs, reviews, gallery), unified user table,
   sessions/JWT, password reset, role checks, booking-fields shadow-write,
   cross-platform auth bridge.

2. **FastAPI + MongoDB (motor)** — `/app/backend/server.py`. Still the **primary**
   backend that the mobile app reaches via `EXPO_PUBLIC_BACKEND_URL`. It services
   `/admin/*`, `/bookings`, `/vehicles`, `/payments/*`, `/provider/*`, `/ai/*`,
   `/auth/otp`, `/auth/reset`, `/events/track`, etc.

The system-prompt environment policy marks `backend/.env: MONGO_URL` as
PROTECTED — we cannot remove it without breaking the Kubernetes preview pod.

## Active Mongo collections in FastAPI

| Collection            | Reads | Writes | Endpoint group                          |
| --------------------- | :---: | :----: | --------------------------------------- |
| `users`               |  ✔︎  |   ✔︎   | auth, providers, admin, vehicles owner  |
| `user_sessions`       |  ✔︎  |   ✔︎   | bridge-cookie + tablet sessions         |
| `vehicles`            |  ✔︎  |   ✔︎   | mobile garage                           |
| `bookings`            |  ✔︎  |   ✔︎   | booking lifecycle                       |
| `payments`            |  ✔︎  |   ✔︎   | Stripe                                  |
| `ratings`             |  ✔︎  |   ✔︎   | post-booking rating                     |
| `otps`                |  ✔︎  |   ✔︎   | phone OTP                               |
| `events`              |       |   ✔︎   | analytics                               |
| `ai_messages`         |       |   ✔︎   | `/ai/diagnose` history                  |
| `max_messages`        |       |   ✔︎   | `/ai/max` chat                          |
| `provider_documents`  |  ✔︎  |   ✔︎   | provider KYC                            |

Total: **~110 distinct Mongo ops in `server.py`**.

## What we did this session (safe deletions only)

1. ✔ `website-netlify/.env`  → removed unused `MONGODB_URI` + `MONGODB_DB` keys
   (Netlify path is 100 % Postgres; these env vars were never read in prod).
2. ✔ `website/api/contact.py` → removed `_persist_mongo()` and the optional
   `MONGODB_URI` fallback. Postgres path is canonical.
3. ✔ Confirmed historical comments in `website-netlify/db/schema.ts` and
   `netlify/functions/lib/auth.ts` are documentation only — kept.

## What is NOT being removed this session (and why)

* **`backend/server.py` Mongo ops** — would break mobile traffic (every
  `/admin`, `/bookings`, `/vehicles`, `/payments`, `/provider/*` route).
  Migration requires a multi-week porting effort with feature-flagged dual
  writes per collection.
* **`backend/.env MONGO_URL`** — Kubernetes-managed protected variable.

## Recommended next milestone (out of scope for this session)

Port one collection at a time to Postgres + Drizzle, oldest collection first
(in this order):

  1. `events`      → trivial append-only, no read-side
  2. `ai_messages` → chat history, low criticality
  3. `vehicles`    → owned by user, simple shape
  4. `otps`        → time-bound, simple shape
  5. `ratings`     → already feeds reviews table
  6. `payments`    → after Stripe webhook port
  7. `provider_documents` → KYC
  8. `bookings`    → core, complex (already dual-written today)
  9. `users` / `user_sessions` → final, after all dependents migrated

Each port should follow the established dual-write pattern (write both,
read from Postgres after backfill + verify counts).

## Production-readiness conclusion

* Mongo **dependency** is real and active for mobile features.
* Mongo **for catalog / FAQs / reviews / bridge auth** is fully gone.
* No code paths still reference deprecated env vars after this session.
