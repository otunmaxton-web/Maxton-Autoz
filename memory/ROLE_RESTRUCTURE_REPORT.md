# Role-Based Dashboard Restructure — Executed

## Reverted the previous "Pro-first mobile" change
The prior session's decision to route EVERY signed-in user into the Pro tab group was rolled back per the new spec. Mobile now uses proper role-based routing:

| Role in DB | Lands on | Sees |
|---|---|---|
| `admin` | `/admin-console` | Admin console |
| `mechanic` (approved) | `/(provider)` | Full Uber-style Pro dashboard: Home / Jobs / Earnings / Wallet / Profile (+ Schedule/Messages/Settings via Profile) |
| `mechanic` (pending) | `/(provider)` | "Become a Maxton Pro" onboarding card as the ONLY interface until KYC approved |
| `user` (customer) | `/(customer)/home` | 6 service categories + Bookings + Vehicles + Messages + Profile — NEVER sees Earnings/Wallet/Online-Offline |

## Customer tab bar — reshaped per spec

Bottom bar (5 tabs, matches your spec's core items):
```
Home  |  Bookings  |  Vehicles  |  Messages  |  Profile
```

* **Home** — 6 service categories (Mobile Mechanic, Towing, Battery Boost, Lockout, Fuel Delivery, Fleet) each with image, short description, starting price, and Book button
* **Bookings** — "My Requests" (rescue + website) merged
* **Vehicles** — garage CRUD
* **Messages** — NEW screen; talks to Netlify `/api/pro/messages` (shared table); polls every 8s until Session C's WebSockets arrive
* **Profile** — account, Quotes shortcut, Become-a-Pro upsell

**Hidden from bottom bar** (still reachable programmatically):
* `diagnose` (AI Assistant) — accessible via the "Ask the AI assistant…" pill on Home
* `notifications`
* `booking` (deep-link only)
* Service catalog dynamic routes

## Service Pro (`/(provider)`) — unchanged spec, existing implementation

Already matches your spec:
* **Home** — online/offline toggle (only enabled after KYC approval), today's earnings, jobs completed, rating, quick actions
* **Jobs** — incoming offer cards with Accept/Decline, active + completed lists
* **Earnings** — today / week / month totals + kobo formatting
* **Wallet** — available / pending balance, Cash Out Now button (currently manual queue since no Paystack key yet)
* **Profile** — bank info, verification status, links to Schedule / Messages / Settings

**Unapproved / non-mechanic on `/(provider)`**: the Pro Home detects `Pro.me()` 404 (or user.role !== mechanic) and renders a full-screen **"Become a Maxton Pro"** onboarding card with 4 benefit tiles + "Start your application" CTA that calls `Mechanics.register({})` + refreshes /me. Fine-print says "Takes 3 minutes • KYC review in 24-48 hours".

## Login screen toggle
* "I need help" label changed to **"Customer"** (matches spec)
* "Service Pro" label unchanged
* When "Service Pro" is selected at login, we now call `Mechanics.register({})` + `refresh()` before `router.replace("/")` so the DB role flips to `mechanic` and the router lands them on `/(provider)`.

## OTP endpoints
Deleted from FastAPI. Mobile signup was already single-step (no OTP). Confirmed 404 in production after `sudo supervisorctl restart backend`.

## Files changed this pass
* `/app/frontend/app/index.tsx` — reverted to role-based routing
* `/app/frontend/app/(customer)/_layout.tsx` — new tab config (Home/Bookings/Vehicles/Messages/Profile)
* `/app/frontend/app/(customer)/messages.tsx` — new screen
* `/app/frontend/app/(provider)/index.tsx` — added "Become a Maxton Pro" onboarding card for unapproved
* `/app/frontend/app/(auth)/login.tsx` — "Customer" label

## Verified locally
* ✅ Lint clean on all touched files
* ✅ Expo restart, preview 200 OK
* ✅ Screenshot confirms customer bottom bar shows Home / Bookings / Vehicles / Messages / Profile
* ✅ Screenshot confirms Home has "OUR SERVICES" section with Mobile Mechanic + Light Duty Tow cards (rest scroll below)

## Blocked on user action
* Click **Save to GitHub → Publish** so the mobile bundle picks up the new customer tabs + Pro onboarding card + reverted routing
* Rebuild the APK once Publish completes — the APK you're currently testing is from before all these changes, which is why login isn't behaving as expected

## Website side (unchanged, already correct)
The website already implements the same role-routing per Session A:
* `/dashboard` bounces mechanics → `/pro/dashboard`
* `/pro/dashboard` bounces non-mechanics → `/dashboard`
* Admin guard already on `/admin`

## Admin login — still waiting on `ADMIN_SEED_SECRET`
To reset `admin@maxtonautoz.com` password you need to either:
1. Paste `ADMIN_SEED_SECRET` from Netlify env so I can call `/api/auth/seed-admin`
2. OR grab the password-reset URL from Netlify Function logs (`auth-forgot-password` function, look for `[auth] PASSWORD_RESET email=admin@maxtonautoz.com url=...`)
