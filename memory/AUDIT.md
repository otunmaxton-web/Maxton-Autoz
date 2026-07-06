# Maxton Autoz — Session A Cleanup Audit
_Generated: 2026-07-06 · Session A of 3 (see chat for B/C plan)_

## 1) High-level topology found

| Surface | Path | Runtime | DB | Status |
|---|---|---|---|---|
| Marketing + customer web | `/app/website-netlify` | Next.js 14 SSR + Netlify Fns | **Postgres (Drizzle)** | ✅ Active — the sole production site |
| Legacy marketing web | `/app/website` | Next.js 14 static | (none of its own) | ❌ **Dead** — 480 MB of unused code |
| Mobile app | `/app/frontend` | Expo Router / RN Web | Talks to both APIs | ✅ Active |
| API — bookings/dispatch/tracking | `/app/backend/server.py` (FastAPI :8001) | Uvicorn | **MongoDB** (localhost) | ⚠️ Legacy — still used by mobile bookings/tracking |
| API — auth, catalog, pro, admin | `/app/website-netlify/netlify/functions/*.mts` | Netlify Fns | **Postgres** | ✅ Active |

## 2) Findings

### 2a) Duplicate website (`/app/website` vs. `/app/website-netlify`)
* No live source file under `/app/backend`, `/app/frontend`, `/app/website-netlify`, `/app/scripts`, `/app/netlify.toml`, or `/app/.github/**` imports from `/app/website`.
* `/app/netlify.toml` `base = "website-netlify"` — Netlify only builds the new site.
* `.github/workflows/website-ci.yml` `paths: ['website-netlify/**']` — CI only watches the new site.
* **Action:** delete `/app/website` (Phase 2).

### 2b) MongoDB usage
* `/app/backend/server.py` uses `motor.motor_asyncio.AsyncIOMotorClient` at lines 17, 29, 43.
* `/app/backend/.env` still declares `MONGO_URL` and `DB_NAME`.
* `/app/backend/requirements.txt` still pins `motor` + `pymongo`.
* The FastAPI backend is the **live** service the mobile app hits for `/api/bookings` (rescue dispatch), `/api/tracking`, `/api/events/track`, mock GPS matrix, Stripe test payments.
* Website (`/app/website-netlify`) is 100% Postgres. Its Mongo remnants (`MONGODB_URI` in `.env` and the `_persist_mongo` no-op in `/app/website/api/contact.py`) are cosmetic.
* **Action for Session A:** cannot rip Mongo out of FastAPI without breaking mobile bookings — that's a Session B / C migration task. Instead I remove Mongo from `/app/website` (deleted in 2a) and confirm no other surface uses Mongo.
* **Action for Session B (deferred):** port FastAPI bookings/tracking/events to Postgres via Drizzle, retire `/app/backend`, then rip motor/pymongo from requirements.

### 2c) Database consolidation
* Website: single `NETLIFY_DATABASE_URL` Postgres — ✅
* Mobile: talks to both FastAPI (Mongo) and Netlify (Postgres) — mixed source of truth. Documented as tech debt.

### 2d) Navigation — "Become a Pro"
Present in:
* `components/Header.tsx` (nav + mobile menu)
* `components/Footer.tsx`
* `components/BecomeProTeaser.tsx` (homepage CTA)
* `app/dashboard/page.tsx` (customer dashboard upsell card)
* `app/become-a-pro/**`, `app/pro/**`

Absent (and needs adding this session):
* Nothing missing on the web side.
* Mobile: only appears in `/(customer)/account.tsx` — reasonable placement, keep.

### 2e) Role-based routing
Current state (post-fix from previous session):
* `/app/frontend/app/index.tsx` routes on `user.role` → customer / provider / admin
* `/app/website-netlify/app/login/page.tsx` routes on `r.user?.role === "mechanic"` → `/pro/dashboard`
* `/app/website-netlify/app/dashboard/page.tsx` bounces `role === "mechanic"` to `/pro/dashboard`
* `/app/website-netlify/components/Header.tsx` hides Become-a-Pro and routes Dashboard link to `/pro/dashboard` for Pros

Missing:
* `/app/website-netlify/app/pro/dashboard/page.tsx` doesn't reject non-mechanic users — a customer who lands there sees the Pro shell. **Needs a guard.**
* `/app/website-netlify/app/admin/**` — need to verify admin guard.

### 2f) Dead / legacy files elsewhere
* `/app/backend/__pycache__/` — ignored, not a real issue.
* `/app/frontend/.metro-cache/` — cache; ignored.
* `/app/tests/` (top-level, 1 file) — orphan legacy tests. Skip for now.

### 2g) Build / lint state
* Website `tsc --noEmit` — clean in a previous run.
* Mobile `eslint` — clean in a previous run except one benign "unused eslint-disable" warning.
* No broken imports detected.

## 3) Session A execution plan

| # | Action | Files touched |
|---|---|---|
| A1 | Delete legacy `/app/website` | 480 MB purge |
| A2 | Drop Mongo env vars from `/app/backend/.env` documentation section (keep MONGO_URL — FastAPI still uses it) | none this session |
| A3 | Add role guard on web `/pro/dashboard` | `app/pro/dashboard/page.tsx` |
| A4 | Add role guard on web `/admin` layout (redirect non-admins) | `app/admin/*` |
| A5 | Add "Become a Pro" pill to Homepage Hero (extra visibility) | `components/Hero.tsx` |
| A6 | Lint + TS check across mobile + website | (verification only) |
| A7 | Write final delta report | `/app/memory/SESSION_A_REPORT.md` |

Session B (blocked on API keys / bigger scope):
* FastAPI → Postgres migration (bookings/tracking/dispatch)
* WebSockets via Pusher/Ably (dispatch, GPS, chat)
* Cloudinary uploads for KYC docs + chat images
* Paystack Transfer for instant cashouts
* Mapbox/Google Maps live routing

Session C:
* GitHub push audit, CI hardening (block on TS/ESLint errors), Netlify deploy verification, mobile EAS build via Publish.
