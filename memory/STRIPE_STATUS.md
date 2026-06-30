# Stripe — Status (2026-06-30)

## Code-level: COMPLETE

The full Stripe Checkout flow is implemented:

* **Mobile:** `/app/frontend/app/(customer)/tracking.tsx` (`pay()`) →
  POSTs to `/api/payments/create-checkout`, then opens
  `checkout_url` via `WebBrowser.openBrowserAsync` (native) or
  `window.location` (web).
* **Backend:** `/app/backend/server.py` line 1025 —
  `POST /api/payments/create-checkout` builds a `stripe.checkout.Session`
  with `client_reference_id=booking_id` and `metadata.booking_id`.
* **Polling:** `GET /api/payments/status/{session_id}` retrieves the session
  and updates the booking's `payment_status` to "paid" when Stripe confirms.

## Runtime: REQUIRES YOUR REAL KEY

The pod environment ships `STRIPE_API_KEY=sk_test_emergent` — this is a
placeholder, NOT a working Stripe secret. All calls into the Stripe SDK with
this value will return a 401 from Stripe itself.

To make Stripe **actually work**, you need to supply ONE of:

1. **Stripe test secret** — `sk_test_51...` (~107 chars) from
   <https://dashboard.stripe.com/test/apikeys>. Place into the protected
   `backend/.env` via Kubernetes secret rotation (Emergent platform), since the
   Agent cannot modify protected env files.
2. **Stripe live secret** — `sk_live_51...` (only for production).

## What was NOT done this session (and why)

* **Stripe webhook** (`POST /api/payments/webhook`) — the current polling-on-return
  flow is adequate for MVP. A webhook gives stronger guarantees (handles
  customer closing the browser mid-pay, async confirmations) but requires a
  publicly reachable URL + webhook signing secret. Defer to post-deploy.
* **Refunds, subscriptions, Apple Pay / Google Pay** — out of scope; user did
  not request.

## Verification steps you can run

```bash
# 1. Confirm the route loads (will 401 because no auth):
curl -is https://maxtonautoz.com/api/payments/status/test | head -5
# Expected: HTTP/2 401  + {"detail":"Not authenticated"}

# 2. After supplying a real STRIPE_API_KEY and signing in via mobile,
#    create a booking, navigate to tracking, tap Pay — you will see a real
#    Stripe Checkout page.
```
