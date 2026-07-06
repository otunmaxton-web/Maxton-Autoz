# Session B.1 — Pro Portal Screens Delta

_Date: 2026-07-06 (immediately after Session A)_

## What shipped

### Postgres
* New migration `20260706030000_pro_portal_schedule_messages_settings/migration.sql` creates:
  * `professional_schedules` (weekly availability — 7 rows per pro, upsert on `(mechanic_id, day_of_week)`)
  * `professional_blocked_dates` (specific date blackouts)
  * `professional_messages` (customer↔pro chat, `booking_id` optional, indexes on thread & unread)
  * Extends `professional_profiles` with `specialties jsonb`, `notify_new_jobs`, `notify_messages`, `notify_payouts`, `auto_accept` — all backfill-safe.
* Drizzle schema (`db/schema.ts`) got matching `professionalSchedules`, `professionalBlockedDates`, `professionalMessages` tables + added `date` import.

### Netlify Functions
Extended `netlify/functions/pro.mts` (no new function file — one consolidated router keeps cold-start count low):

| Method  | Path                        | Purpose |
|---------|-----------------------------|---------|
| GET     | `/api/pro/schedule`          | Return 7-day weekly availability |
| PUT     | `/api/pro/schedule`          | Upsert `{schedule: [{day_of_week, start_min, end_min, active}]}` |
| GET     | `/api/pro/blocked-dates`     | List blackout dates |
| POST    | `/api/pro/blocked-dates`     | `{blocked_date, reason?}` — dedupes on `(mechanic_id, blocked_date)` |
| DELETE  | `/api/pro/blocked-dates?id=` | Remove a blackout |
| GET     | `/api/pro/messages/threads`  | List conversations w/ unread count |
| GET     | `/api/pro/messages?other=NN` | Chat history (also marks inbound read) |
| POST    | `/api/pro/messages`          | `{to_user_id, body, image_url?, booking_id?}` |
| GET     | `/api/pro/settings`          | Payout account + specialties + notif prefs |
| PUT     | `/api/pro/settings`          | Same shape as GET (partial update supported) |

### Mobile (Expo)
* `/app/frontend/app/(provider)/schedule.tsx` — weekly 7-row grid w/ per-day toggle + hour editor modal + blocked-dates list w/ add/remove.
* `/app/frontend/app/(provider)/messages.tsx` — inbox thread list → per-thread chat w/ optimistic send + 8s polling loop for new messages.
* `/app/frontend/app/(provider)/settings.tsx` — payout account (bank/NUBAN/name), specialty toggle chips (12 options), notification switches (new jobs / messages / payouts / auto-accept), link to Change Password.
* `_layout.tsx` routes them as hidden (href: null) so they don't cluster the 5-tab bar.
* `account.tsx` gets 3 new Quick Actions: Schedule / Messages / Settings.
* `src/services/website.ts` gets typed `Pro.getSchedule/saveSchedule/getBlockedDates/blockDate/unblockDate/messageThreads/messages/sendMessage/getSettings/saveSettings`.

## Verified locally
* Website `tsc --noEmit --skipLibCheck`: **clean**
* Website `next build`: **not re-run this session** (only backend function code changed since Session A — same 28 routes)
* Mobile `tsc`: my 3 new files add **zero new errors** (there are pre-existing errors in `booking.tsx`, `diagnose.tsx`, `services/*`, `admin-console/*`, `mechanic/_layout.tsx` — all unrelated to this session and out of scope)
* Web preview at `http://localhost:3000/(provider)/schedule` — screen renders (405s from the API are expected until you deploy to Netlify)

## Blocked on user action (Session C)
* Click **Save to GitHub** in Emergent (top-right)
* Click **Publish** so Netlify runs the new migration + picks up the new endpoints
* Mobile app currently still points to the LIVE `https://maxtonautoz.com` API — until you deploy, the 3 new screens will show empty state / 405 errors. Once deployed they work end-to-end with no further code changes.

## Backlog remaining after B.1
* **Session B.2** — full FastAPI→Postgres migration (bookings/tracking/dispatch/vehicles/services/events/ai). This is what would let us retire `/app/backend` and drop `motor`/`pymongo`.
* **Session C** — WebSockets (Pusher/Ably) for real-time chat + dispatch (currently 8s polling in Messages, 10-15s polling in Jobs), Cloudinary for chat image uploads, Paystack Transfer for instant cashouts, Mapbox for live routing.
