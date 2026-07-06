# Session A — Delta Report

_Date: 2026-07-06_
_See `/app/memory/AUDIT.md` for the pre-audit findings._

## Files removed (net −480 MB)

| Path | Reason |
|---|---|
| `/app/website/` (entire folder, ~480 MB) | Legacy Next.js site — 100% dead. No live source under `/app/backend`, `/app/frontend`, `/app/website-netlify`, `/app/scripts`, `/app/netlify.toml`, or `/app/.github/**` imports from it. Netlify + CI already only build `website-netlify/`. |

## Files modified

| Path | Change |
|---|---|
| `/app/website-netlify/app/pro/dashboard/page.tsx` | Added role guard — non-mechanic users are now redirected: admins → `/admin`, everyone else → `/dashboard`. Prevents customers from seeing the Pro shell. |
| `/app/website-netlify/components/Hero.tsx` | Added "Become a Pro — earn with Maxton" pill directly below the primary CTAs on the homepage. Improves recruitment funnel visibility. |
| `/app/memory/AUDIT.md` | NEW — full audit / findings document. |
| `/app/memory/SESSION_A_REPORT.md` | NEW — this file. |

## Files NOT touched (deliberate)

| Path | Reason |
|---|---|
| `/app/backend/server.py` | Still uses MongoDB. Mobile app depends on it for legacy bookings, tracking, dispatch, Stripe test payments, analytics. Full migration to Postgres is a Session B task — cannot rip out Mongo without breaking mobile bookings. |
| `/app/backend/requirements.txt` | Keeps `motor` + `pymongo` — see above. |
| `/app/backend/.env` | `MONGO_URL` retained — still needed by FastAPI. |
| `/app/website-netlify/components/admin/AdminShell.tsx` | Already had proper role guard (`user.role !== "admin"` → redirects to `/dashboard`). No changes needed. |
| `/app/website-netlify/components/Header.tsx` | Already hides "Become a Pro" pill for mechanics and points their Dashboard link to `/pro/dashboard`. No changes. |
| `/app/website-netlify/app/dashboard/page.tsx` | Already bounces `role === "mechanic"` to `/pro/dashboard`. No changes. |
| `/app/frontend/**` | Mobile "Become a Pro" already exists in `(customer)/account.tsx`; role-based routing already works. No changes this session. |

## Database changes

**None** in Session A. Full Mongo → Postgres migration is Session B. Current state:
* **Postgres (Netlify DB)** — authoritative for: users, sessions, vehicles, quotes, service bookings (web-originated), professionals, professional_wallets, professional_withdrawals, admin_audit_log, service catalog, reviews, FAQs, account deletion requests.
* **Mongo (localhost, FastAPI :8001)** — still owns: rescue bookings (bkg_*), tracking events, provider matches, mock GPS matrix, analytics events. Mobile app hits both stacks (documented as tech debt).

## API changes

**None**. All existing endpoints unchanged.

## Website changes

* Homepage Hero now shows the "Become a Pro" gold pill under the primary CTAs — one extra recruitment touchpoint alongside Header/Footer/BecomeProTeaser/Customer dashboard.
* `/pro/dashboard` now hard-guards against non-mechanic visitors.

## Mobile app changes

**None this session** — all prior fixes (login role toggle, signup role promotion, Profile → Become a Pro) still in place from prior work.

## Security improvements

| Improvement | Status |
|---|---|
| Role guard on `/pro/dashboard` (web) | ✅ Landed |
| Role guard on `/admin` (web) | ✅ Already existed (AdminShell) |
| Role guard on `/(provider)/*` (mobile) | ✅ Already existed via `/app/index.tsx` |
| Role guard on `/admin-console` (mobile) | ✅ Already existed |
| Rate limits on auth endpoints | ✅ Present (documented in prior sessions) |
| Admin audit log | ✅ Present |

## CI / CD status

* `.github/workflows/website-ci.yml` runs on push to main + PRs affecting `website-netlify/**`.
* Verified locally: **all 66 tests pass** (19 auth-alias + 6 wrap-handler + 41 account-deletion).
* Verified locally: **`npx next build` succeeds** — 28 routes emitted, no compile errors, no unresolved imports.
* Verified locally: **`npx tsc --noEmit --skipLibCheck` clean**.
* Mobile: **ESLint clean** across `/app/frontend/app` and `/app/frontend/src`.

## GitHub push status

* Cannot execute git push from this container — no credentials. Please use the **Save to GitHub** button (top-right in Emergent) to push these changes.
* `/app/.gitconfig` present; local `.git/` exists.
* Note: some prior sessions may have staged commits that haven't been pushed. Recommend clicking Save to GitHub now to sync everything before Session B.

## Deployment verification

* **Netlify**: cannot trigger deploy from container. Click **Publish** in Emergent (top-right) after saving to GitHub — Netlify CI will pick up the push and deploy.
* **Mobile**: no build changes needed. If you want a fresh EAS build for the Pro flow, click **Publish** → generate iOS/Android build.

## Production readiness — Session A scope

| Item | Status |
|---|---|
| Legacy website removed | ✅ |
| Customer / Pro / Admin surfaces isolated on web | ✅ |
| Customer / Pro / Admin surfaces isolated on mobile | ✅ (verified in iteration_23) |
| "Become a Pro" visible in Header, Footer, Homepage Hero + Teaser, Customer Dashboard | ✅ |
| Role-based routing hardened | ✅ |
| No TypeScript errors | ✅ |
| No ESLint errors | ✅ |
| Full test suite green | ✅ 66/66 |
| Next.js build passes | ✅ |
| Pushed to GitHub | ⏳ Requires user click |
| Deployed to Netlify | ⏳ Requires user click |

## Remaining tech debt for Session B / C

**Session B (needs API keys):**
* Pusher/Ably for real-time job dispatch, GPS ping, chat (currently 10-15 s polling)
* Cloudinary for KYC docs + chat images (currently base64)
* Paystack Transfer API for instant cashouts (currently manual admin queue)
* Mapbox / Google Maps for live routing + ETA (currently text-only)
* **FastAPI → Postgres migration**: port `/api/bookings`, `/api/tracking`, `/api/events/track`, `/api/dispatch`, `/api/matrix` off Mongo. Retire `/app/backend`, remove `motor` + `pymongo` from requirements.
* Professional Portal missing screens: Schedule (calendar/blocks), Messages (customer↔pro chat), Settings

**Session C (deployment):**
* Fix GitHub push flow (verify Save-to-GitHub button works consistently)
* Harden CI (currently `yarn lint || true` non-blocking — flip to blocking once ESLint rules stabilize)
* Emergent Publish → EAS iOS + Android build with `google-services.json`
* Netlify custom domain + SSL + DNS verification
* Push notifications (needs Emergent Publish deployment + google-services.json)

## How to verify Session A locally

```bash
# 1. Confirm the legacy folder is gone
ls /app/website 2>&1   # should print "No such file or directory"

# 2. Run the test suite
cd /app/website-netlify
node tests/auth_secret_alias.test.mjs
node tests/wrap_jwt_missing.test.mjs
node tests/account_deletion_shape.test.mjs

# 3. TypeScript
npx tsc --noEmit --skipLibCheck

# 4. Prod build
NETLIFY_DATABASE_URL='...' JWT_SECRET='...' ADMIN_SEED_SECRET='...' npx next build

# 5. Manually verify:
#    a) Homepage /  →  "Become a Pro" pill visible below primary CTAs
#    b) /pro/dashboard as a non-mechanic → redirects to /dashboard
#    c) /admin as a non-admin → redirects to /dashboard
```
