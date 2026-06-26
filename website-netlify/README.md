# Maxton Autoz — Website

Next.js 14 (App Router) site for Maxton Autoz & Services, deployed to Netlify
with TypeScript Netlify Functions backed by Postgres (Drizzle ORM).

## Tech Stack

- **Frontend**: Next.js 14, Tailwind CSS, React 18
- **Backend**: Netlify Functions (classic AWS Lambda, Node 20, `.mts`)
- **Database**: Netlify Database (managed Neon Postgres) via Drizzle ORM
- **Auth**: Custom JWT (HS256 via `jose`), bcrypt password hashing
- **Payments** (planned): Paystack (NGN)

## Local Development

```bash
yarn install
cp .env.example .env             # then fill in values
yarn dev                          # next dev on :4000
# OR for Netlify Functions + redirects:
yarn netlify:dev                  # netlify dev (uses netlify.toml)
```

### Required env vars

See `.env.example` for the full list with comments. Minimum to boot:

- `NETLIFY_DATABASE_URL` — Postgres connection string
- `JWT_SECRET` — 64-char hex (generate with `openssl rand -hex 32`)
- `ADMIN_SEED_SECRET` — 64-char hex (gates `/api/auth/seed-admin` and `/api/db-preflight`)

## Database

Schema lives in `db/schema.ts`. After any change:

```bash
npx drizzle-kit generate          # emits SQL to netlify/database/migrations
```

Netlify auto-applies migrations on deploy (the `netlify/database/migrations`
path is required by Netlify Database).

The initial migration seeds an admin: `admin@maxtonautoz.com` /
`TempPassword123!` with `must_change_password=true`.

## Authentication Flow

```
/login   -> POST /api/auth/login    -> JWT (access 15m, refresh 30d)
/register-> POST /api/auth/register -> auto-signs-in
/admin   -> reads user.role === "admin" from /api/auth/me
```

- Access tokens are short-lived JWTs (HS256, 15 min)
- Refresh tokens (30 d) have their SHA-256 hash stored in `users.refresh_token_hash` for rotation + reuse detection
- Frontend stores them in `localStorage` as `maxton.access_token` / `maxton.refresh_token`
- Cookie mode available: send header `x-auth-mode: cookie` → HttpOnly + SameSite=Lax + Secure (in prod)

## Ops Endpoints

| Endpoint | Auth | Purpose |
|---|---|---|
| `GET /api/db-preflight` | none in dev, `x-seed-secret` header in prod | Verify env vars, host, run `SELECT 1` |
| `GET /api/auth/diagnose` | `x-seed-secret` | Full env + admin + DB audit |
| `POST /api/auth/seed-admin` | `x-seed-secret` | Reset admin password to `ADMIN_SEED_PASSWORD` |

## Deployment (Netlify)

1. Provision Netlify Database (Site → Database → Initialize)
2. Copy the connection string
3. Site configuration → Environment variables → add `NETLIFY_DATABASE_URL` + all values from `.env.example`
4. Deploys → Trigger deploy → Clear cache and deploy site

### Verifying deploy health

```bash
curl -s https://your-site.netlify.app/api/db-preflight -H "x-seed-secret: $ADMIN_SEED_SECRET"
# Expected: { "ok": true, "select_1": { "ok": true, "ms": <100 } }
```

## Testing

```bash
yarn build                                       # full Next.js build
npx tsc --noEmit --skipLibCheck                  # TypeScript only
node tests/auth_secret_alias.test.mjs            # JWT helpers
node tests/wrap_jwt_missing.test.mjs             # error classification
```

## File Layout

```
app/                       # Next.js App Router pages
components/                # Shared React components
lib/                       # Client-side utilities (services, authContext)
db/                        # Drizzle schema + connection pool
netlify/
  functions/               # .mts serverless functions
    lib/                   # auth.ts, wrap.ts, logger.ts
    auth-*.mts             # auth endpoints
    admin-*.mts            # admin RBAC endpoints
    booking.mts, quote.mts, contact.mts, vehicles.mts
    db-preflight.mts       # ops health endpoint
  database/migrations/     # Drizzle migrations (auto-applied by Netlify)
tests/                     # esbuild-bundled unit tests
netlify.toml               # build cmd, redirects, security headers
drizzle.config.ts          # Drizzle Kit config
```

## Security Posture

- HSTS (2 years), X-Frame-Options=DENY, CSP, X-Content-Type-Options=nosniff, Referrer-Policy=strict-origin-when-cross-origin, Permissions-Policy (no camera/mic/geo by default)
- Bcrypt 12 rounds for passwords
- Rate-limit: 5 register / 15 min, 10 login / 15 min, 3 forgot-password / 15 min per IP+email (Postgres-backed buckets in `auth_attempts` table)
- Cookies: `HttpOnly`, `SameSite=Lax`, `Secure` in production (`COOKIE_SECURE=true`)
- All function errors funnelled through `wrapHandler` → friendly JSON, no stack traces in prod responses
- Structured logger redacts passwords, tokens, JWTs, connection strings before emitting
- Sensitive diagnostic endpoints (`/db-preflight`, `/auth/diagnose`) gated by `ADMIN_SEED_SECRET` in production
