# Session B.2a — Analytics + Auth off FastAPI

## Scope executed (safe slice)
Migrated 3 endpoints off FastAPI/Mongo to Netlify/Postgres. Left bookings/tracking/AI on FastAPI (deferred to B.2b/c — too risky in one shot).

## Files added
| Path | Purpose |
|---|---|
| `netlify/database/migrations/20260706040000_analytics_events/migration.sql` | New `analytics_events` table (bigserial pk, user_id nullable, event_type, jsonb meta, hashed ip, ua, created_at + 2 indexes) |
| `netlify/functions/events-track.mts` | POST /api/events/track — anonymous ok, JWT optional, defensive (never throws to caller), IP hashed with `ANALYTICS_IP_SALT` for NDPR/GDPR |
| `db/schema.ts` — no export added (raw SQL access is fine, table stays out of Drizzle typing to keep bundle lean) |

## Files modified
| Path | Change |
|---|---|
| `netlify.toml` | Added `/api/events/track → /.netlify/functions/events-track` redirect (force=true) |
| `netlify/functions/pro.mts` | Fixed 5 handlers I introduced in B.1 that called `requireAuth` synchronously — must be `await requireAuth(event)` returning `{user, payload} | {error}` |
| `frontend/src/analytics.ts` | Swapped `api.post("/events/track"…)` → `websiteApi.post("/events/track"…)` |
| `frontend/app/(auth)/forgot-password.tsx` | Uses `Auth.forgotPassword()` (Netlify) instead of `api.post("/auth/forgot-password"…)` (FastAPI) |
| `frontend/app/(auth)/reset-password.tsx` | Uses `Auth.resetPassword()` instead of `api.post("/auth/reset-password"…)` |

## Verified locally
* Website `tsc --noEmit --skipLibCheck` **clean**
* Website `next build` **passes** — 28 routes, no new errors
* Mobile lint **clean** on all 3 touched files
* Expo restart + web preview 200 OK

## Still on FastAPI (deferred)
| Endpoint | Reason kept |
|---|---|
| `POST /api/bookings` (rescue booking) | Complex — kobo pricing, mock GPS provider matching. Needs its own Session B.2b (~2h) |
| `GET  /api/bookings` (list) | Same as above — mobile home/history/notifications still call FastAPI |
| `GET  /api/bookings/:id` | Same |
| `GET  /api/tracking/:booking_id` | Mock GPS state machine. Session B.2b |
| `GET  /api/vehicles` + POST/DELETE | Different path shape than Netlify (`?id=` vs `/id`) — need mobile screen edits. Session B.2b |
| `GET  /api/services` | Similar shape mismatch. Session B.2b |
| `POST /api/ai/diagnose` + `/api/ai/max` | LLM chats — need Emergent LLM key wiring in Netlify. Session B.2c |
| `POST /api/provider/documents` | KYC uploads. Session B.2c |

## Blocked on user action to go live
* Click **Save to GitHub** → **Publish** so Netlify runs the new migration + exposes `/api/events/track` on Postgres. Until then mobile analytics continues hitting FastAPI (backwards-compatible — no error surface for users).

## After deploy
* Mobile analytics traffic drops off `/app/backend` — you should see `/api/events/track` disappear from FastAPI backend.out.log
* `analytics_events` rows begin populating in Netlify Postgres — visible via admin console once we build a Session C reporting UI

## Session C — still blocked on API key
Pusher / Ably credentials needed. Please pick one:
* Pusher: `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`, `PUSHER_CLUSTER` from https://pusher.com/channels
* Ably: `ABLY_API_KEY` from https://ably.com/accounts
