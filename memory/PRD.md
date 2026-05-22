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
