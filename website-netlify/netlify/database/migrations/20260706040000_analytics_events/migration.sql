-- Session B.2a — analytics events on Postgres (replaces FastAPI /api/events/track).

CREATE TABLE IF NOT EXISTS analytics_events (
  id           bigserial PRIMARY KEY,
  user_id      integer,                    -- optional (fk users.id) — anonymous events allowed
  event_type   text NOT NULL,
  meta         jsonb NOT NULL DEFAULT '{}'::jsonb,
  user_agent   text,
  ip_hash      text,                        -- hashed source IP for privacy-friendly rate/geo
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_analytics_events_type_time ON analytics_events (event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analytics_events_user_time ON analytics_events (user_id, created_at DESC);
