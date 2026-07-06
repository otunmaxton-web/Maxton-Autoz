-- Session B.1 — Pro portal Schedule / Messages / Settings tables
-- Idempotent, uses IF NOT EXISTS so re-runs are safe.

CREATE TABLE IF NOT EXISTS professional_schedules (
  id           serial PRIMARY KEY,
  mechanic_id  integer NOT NULL,
  day_of_week  integer NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),  -- 0=Sun..6=Sat
  start_min    integer NOT NULL DEFAULT 480  CHECK (start_min BETWEEN 0 AND 1440),  -- default 08:00
  end_min      integer NOT NULL DEFAULT 1080 CHECK (end_min BETWEEN 0 AND 1440),    -- default 18:00
  active       boolean NOT NULL DEFAULT true,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (mechanic_id, day_of_week)
);
CREATE INDEX IF NOT EXISTS idx_pro_schedules_mechanic ON professional_schedules (mechanic_id);

CREATE TABLE IF NOT EXISTS professional_blocked_dates (
  id           serial PRIMARY KEY,
  mechanic_id  integer NOT NULL,
  blocked_date date NOT NULL,
  reason       text NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (mechanic_id, blocked_date)
);
CREATE INDEX IF NOT EXISTS idx_pro_blocked_mechanic ON professional_blocked_dates (mechanic_id);

CREATE TABLE IF NOT EXISTS professional_messages (
  id            serial PRIMARY KEY,
  booking_id    integer,                    -- optional link to a booking / job
  from_user_id  integer NOT NULL,           -- fk users.id (soft)
  to_user_id    integer NOT NULL,           -- fk users.id (soft)
  body          text NOT NULL DEFAULT '',
  image_url     text,                        -- optional Cloudinary/base64 pointer
  created_at    timestamptz NOT NULL DEFAULT now(),
  read_at       timestamptz
);
CREATE INDEX IF NOT EXISTS idx_pro_messages_thread ON professional_messages (from_user_id, to_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pro_messages_to ON professional_messages (to_user_id, read_at);
CREATE INDEX IF NOT EXISTS idx_pro_messages_booking ON professional_messages (booking_id);

-- Extend professional_profiles with settings fields (add-column safe)
ALTER TABLE professional_profiles
  ADD COLUMN IF NOT EXISTS specialties        jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS notify_new_jobs    boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_messages    boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS notify_payouts     boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS auto_accept        boolean NOT NULL DEFAULT false;
