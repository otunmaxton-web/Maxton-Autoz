# Maxton Autoz – Product Requirements

## Overview
Premium roadside assistance + on-demand mechanic mobile app (Expo React Native + FastAPI + MongoDB). Two roles: Customer & Service Provider. Inspired by Uber + AAA. Optimized for emergencies (one-tap rescue).

## MVP Features
**Customer**
- Auth: JWT (email/password) + Emergent Google sign-in
- Vehicle registry (CRUD)
- Home: nearby providers strip, services grid, big "Request Help Now" emergency CTA
- Booking flow: service detail → vehicle → location → confirm (auto-assigns nearest online provider)
- Live tracking: ETA countdown, provider info, call/cancel/pay buttons
- AI Mechanic chat: Claude Sonnet 4.5 via Emergent LLM key for symptom diagnosis
- Stripe Checkout payment (test mode)
- Service history with status pills

**Provider**
- Availability toggle (online/offline)
- Job feed (accept/decline/arrive/complete)
- Earnings dashboard with weekly bar chart
- Verified Pro profile

## Tech
- Backend: FastAPI + Motor (MongoDB) at /api
- Auth: JWT + Emergent session token (dual)
- AI: emergentintegrations LlmChat (anthropic/claude-sonnet-4-5-20250929)
- Payments: Stripe Checkout (sk_test_emergent)
- Frontend: Expo Router (file-based), file-based routes `(auth)`, `(customer)`, `(provider)`
- Map: ImageBackground mock (no Google Maps key provided)

## Notable Endpoints
`/api/auth/{register,login,me-secure,google/session}`, `/api/vehicles`, `/api/services`, `/api/bookings`, `/api/providers/nearby`, `/api/provider/{availability,jobs,job-action,earnings}`, `/api/ai/diagnose`, `/api/payments/{create-checkout,status/:id}`, `/api/ratings`, `/api/seed`.

## Business Enhancement
**Maxton Premium subscription** upsell on customer Account screen ($14.99/mo) → unlocks priority dispatch & 20% off. Increases LTV vs pay-per-rescue.

## 2026-06 — CRITICAL PRODUCTION FIXES (20-point directive) — COMPLETE (pending user deploy)
- Dispatch: mobile bookings now write ONLY to Netlify/Postgres (POST /api/booking). Claim is a Postgres transaction with SELECT..FOR UPDATE (Open→Reserved→Assigned), duplicate assignment impossible. Broadcast rounds: 60s window (admin-tunable), radius grows per round (10km base +10km/round, 50km cap). Priority score (distance/rating/acceptance/completion/activity, admin weights) logged to admin_audit_log on every assignment. Pro feed polls 5s + countdown chips.
- Validation: past date/time blocked at frontend + booking.mts + DB trigger (Africa/Lagos). Coming-soon services (car_rental_fleet, maxton_premium) blocked at UI + API (setting: coming_soon_services).
- Customer: Garage Postgres-only CRUD (+Edit, +VIN), booking vehicle select fixed, history timeline + cancel w/ 30% fee (fee only when pro assigned; stored on booking + audit log), Cash-on-Completion REMOVED (card/transfer only, MOCKED processing), Become-a-Pro removed from customer surfaces, Maxton Premium = COMING SOON.
- Pro: KYC upload bug fixed (was writing to FastAPI/Mongo, now Netlify accepts image_base64+doc_number+expires_at), Delete Account flow added (docs deleted, mechanic marked status=deleted, financial records preserved).
- Branding: Maxton logo now app icon/adaptive/splash/favicon (was Emergent logo!), onboarding hero local asset, share screen + URLs → https://www.maxtonautoz.com (vercel refs removed).
- DB migration 20260712040000: bookings +payment_method/reserved_*/cancelled_*/cancellation_*; indexes bookings/jobs/contacts/users/mechanics; booking_not_in_past trigger.
- REMAINING FastAPI use: /ai/max + /ai/diagnose chat only (preview env). All other mobile flows are Netlify/Postgres.
- BLOCKED/MOCKED: Paystack/Flutterwave (no keys), WebSockets (polling), push notifications (need google-services.json + build).
- ⚠ Requires Netlify deploy for: bookings-cancel, new booking validations, dispatch countdown fields, image_base64 doc upload, admin settings dispatch section, migration.
