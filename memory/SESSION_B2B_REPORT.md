# Session B.2b — Read Endpoints Now Prefer Netlify Postgres

## What shipped
Session B.2b covered the **read-only** endpoints only. Writes (booking create with kobo pricing + mock GPS dispatch) stay on FastAPI because migrating them requires either WebSockets (blocked on Session C) or rewriting the whole dispatch state machine (~3h on its own).

## Files modified

| Path | Change |
|---|---|
| `frontend/app/(customer)/home.tsx` | `Bookings.mine()` + `Vehicles.list()` now called in parallel with FastAPI. FastAPI preferred for `vehicle` (has `vehicle_id`/`year:int` shape) and `active` booking indicator (has live status). Netlify Postgres provides fallback data when FastAPI is unreachable. |
| `frontend/app/(customer)/history.tsx` | Netlify `Bookings.mine()` promoted to **primary** in the merge, FastAPI now the fallback. Both still merge so users see rescue (`bkg_`) + website (`bk_`) bookings unified. |
| `frontend/app/(customer)/notifications.tsx` | Now dual-reads Netlify + FastAPI, normalized to same shape. Was FastAPI-only before. |
| `frontend/app/(customer)/vehicles.tsx` | `Vehicles.list()` normalized (converts `{ id, year:string }` → `{ vehicle_id, year:int }`) and merged into the FastAPI list; deduplicated by plate. Add/delete writes still hit FastAPI as primary + mirror to Netlify. |

## Files NOT modified (deliberate)
* `booking.tsx` — `POST /api/bookings` and `GET /api/services` remain on FastAPI. Migration = rebuilding mock GPS dispatch in Postgres = Session B.2c work.
* `diagnose.tsx` + `max.tsx` — AI chats still on FastAPI (needs Emergent LLM key wiring in Netlify).
* `verification.tsx` — provider documents still on FastAPI (needs Cloudinary for KYC).

## Verified locally
* ESLint clean on all 4 touched files
* Expo restart + preview 200 OK
* Website unchanged this session (no backend edits) — still builds cleanly

## Impact
* When FastAPI/Mongo goes fully offline, mobile users still see:
  * ✅ Home screen renders with categories + Netlify vehicles + Netlify bookings
  * ✅ History screen shows all Netlify bookings
  * ✅ Notifications shows Netlify booking status changes
  * ✅ Vehicles garage shows Netlify vehicles
  * ❌ New rescue booking still needs FastAPI (kobo pricing + dispatch)
  * ❌ AI chat still needs FastAPI
  * ❌ KYC upload still needs FastAPI

## Blocked on user action
* Click **Save to GitHub** → **Publish** to deploy the previously-added `/api/events/track` endpoint. No new backend changes in this session — the mobile edits work against the already-live Netlify endpoints.

## Session B.2c remaining (~2-3h, needs its own session)
* Port `POST /api/bookings` (kobo pricing + provider matching) to Postgres. Requires re-implementing the mock GPS dispatch state machine.
* Port `GET /api/tracking/:id` — mock GPS positions.
* Port `GET /api/services` (mobile shape).
* Port `POST /api/ai/diagnose` + `POST /api/ai/max` to Netlify Functions using Emergent LLM key.
* Port `POST /api/provider/documents` to Cloudinary-backed Netlify function.
* Retire `/app/backend`, drop `motor` + `pymongo` from `requirements.txt`.
* Session C — needs Pusher/Ably credentials (user chose to skip this session).
