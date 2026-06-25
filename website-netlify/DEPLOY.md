# Maxton Autoz — Deploy in 5 Minutes

> **⚠️ Architecture update (current):** This site now runs on **Netlify** and stores all
> data (users, bookings, quotes, contact messages, vehicles) in the **Netlify Database**
> (managed Postgres) via Drizzle ORM. The external MongoDB dependency has been removed —
> **you no longer set `MONGODB_URI`.** The sections further down that mention Vercel,
> Python, or MongoDB are legacy notes kept for history; follow this top section instead.

## Authentication & database setup (Netlify)

**Database** — nothing to provision. The Netlify Database is created automatically on the
first deploy, and the schema + the default admin account are applied from
`netlify/database/migrations/` during the deploy (Netlify runs migrations for you).

**Required environment variables** (Netlify → Site settings → Environment variables) —
these sign the JWTs and must be present and stable across deploys:

| Name | Required | Notes |
|------|----------|-------|
| `JWT_SECRET` | **yes** | Long random string; signs access tokens |
| `JWT_REFRESH_SECRET` | **yes** | Different long random string; signs refresh tokens |
| `JWT_RESET_SECRET` | **yes** | Different long random string; signs password-reset tokens |

**Optional environment variables:**

| Name | Default | Purpose |
|------|---------|---------|
| `ADMIN_EMAIL` | `admin@maxtonautoz.com` | Email the diagnose/seed endpoints treat as admin |
| `ADMIN_SEED_SECRET` | — | Enables `POST /api/auth/seed-admin` & `/api/auth/diagnose` (admin recovery) |
| `ADMIN_SEED_PASSWORD` | — | Password used when (re)seeding the admin via that endpoint |
| `COOKIE_SECURE` | `true` on Netlify | Set cookies as Secure; also hides error detail in responses |
| `SENDGRID_API_KEY` / `SENDGRID_FROM_EMAIL` / `CONTACT_TO_EMAIL` | — | Email notifications for contact/booking forms |

**Default admin** — after the first deploy the admin account already exists:

- Email: `admin@maxtonautoz.com`
- Password: `TempPassword123!`
- The account is flagged **must-change-password**, so the first sign-in is redirected to
  `/change-password` before any admin page is reachable.

**Health check** — with `ADMIN_SEED_SECRET` set, you can verify everything end-to-end:

```bash
curl -s "https://<your-site>/api/auth/diagnose" -H "x-seed-secret: <ADMIN_SEED_SECRET>"
```

It reports which env vars are present, whether the database is reachable, and whether the
admin account exists with the correct role.

---

<details>
<summary>Legacy notes (Vercel / Python / MongoDB — no longer used)</summary>


> **Important:** every command below runs on **YOUR computer**, not inside Emergent. I cannot run them for you because I don't have access to your GitHub, Vercel, or DNS accounts.

The Next.js project at `/app/website` is **already** git-initialised, lint-clean, and Vercel-ready. The contact form is wired to a self-contained **Python serverless function** (`api/contact.py`), so the website runs entirely on Vercel — **no separate backend host required.**

---

## 🐍 The Python serverless function

`api/contact.py` is a Vercel-native Python function. It:

- Receives `POST /api/contact` with `{ name, email, phone, topic, message }`
- Validates payload (email regex, length limits, allowed topic enum)
- Persists to MongoDB if `MONGODB_URI` env var is set
- Sends an email via SendGrid if `SENDGRID_API_KEY` + `SENDGRID_FROM_EMAIL` env vars are set
- Always logs to stdout (visible in Vercel → Project → Logs)
- Returns `{ ok: true, id: "msg_xxxx", stored: bool, emailed: bool }`

Python deps (just `pymongo` for Mongo support) live in `requirements.txt`. Vercel installs them automatically.

### Environment variables (Vercel → Settings → Environment Variables)

| Variable | Required? | Description |
|---|---|---|
| `MONGODB_URI` | optional | `mongodb+srv://user:pw@cluster.mongodb.net/` (or any standard URI) |
| `MONGODB_DB` | optional | DB name (default `maxton_autoz`) |
| `SENDGRID_API_KEY` | optional | `SG.xxxxxxxx` |
| `SENDGRID_FROM_EMAIL` | optional | Verified sender, e.g. `noreply@maxtonautoz.com` |
| `CONTACT_TO_EMAIL` | optional | Inbox for submissions (default `hello@maxtonautoz.com`) |

Without any env vars, contact submissions are **logged** to Vercel's Function Logs — you can still see every message there even before you wire Mongo or SendGrid.

---

## ⚡ Fastest path (5 minutes, no terminal)

### 1. Get the code onto your computer
- **Option A** (in this Emergent IDE): use **Push to GitHub** (top-right button) and let it create a repo. The whole `/app` folder pushes — Vercel will use the `website` subdirectory.
- **Option B** (manual): from any terminal with the project copied locally:
  ```bash
  cd /path/to/website
  git remote add origin git@github.com:YOUR-USERNAME/maxton-autoz-website.git
  git push -u origin main
  ```

### 2. Deploy to Vercel
1. Open **<https://vercel.com/new>**
2. Click **Import** next to the `maxton-autoz-website` repo
3. **Root Directory:** `website` (only if you pushed the whole `/app` monorepo — otherwise leave default)
4. **Framework:** Next.js (auto-detected)
5. Click **Deploy** → wait ~90 seconds
6. You'll get a live URL like `https://maxton-autoz-website-xxxx.vercel.app`

### 3. Set environment variables (optional but recommended)
In the Vercel project → **Settings → Environment Variables**, add any of these you have:

| Name | Value | Environment |
|------|-------|-------------|
| `MONGODB_URI` | your MongoDB Atlas URI | Production |
| `MONGODB_DB` | `maxton_autoz` (default) | Production |
| `SENDGRID_API_KEY` | `SG.xxx...` | Production |
| `SENDGRID_FROM_EMAIL` | `noreply@maxtonautoz.com` (verified sender) | Production |
| `CONTACT_TO_EMAIL` | `hello@maxtonautoz.com` (where submissions land) | Production |

Then **Deployments → Redeploy** so the env picks up. Without any of these, the contact form still works — submissions are logged in **Vercel → Project → Logs** (filter by function `api/contact`).

### 4. Add `maxtonautoz.com` (or your domain)
1. Vercel → your project → **Settings → Domains**
2. Type **`maxtonautoz.com`** → click **Add** → it shows you a "Configure" panel
3. Also add **`www.maxtonautoz.com`** with the "Redirect to `maxtonautoz.com`" toggle

### 5. Add DNS at your registrar (Namecheap / GoDaddy / Cloudflare / Truehost / etc.)

Vercel will show you the exact records, but they are almost always:

| Type | Name (Host) | Value | TTL |
|------|------|-------|-----|
| `A` | `@` (root) | `76.76.21.21` | 3600 (1h) |
| `CNAME` | `www` | `cname.vercel-dns.com` | 3600 (1h) |

**Common registrar instructions:**

<details>
<summary><b>Namecheap</b></summary>

Domain List → **Manage** → **Advanced DNS** → **Add new record** for each row above.
Set "Host" to `@` for the A record, `www` for the CNAME. Set "TTL" to "Automatic".
</details>

<details>
<summary><b>GoDaddy</b></summary>

My Products → DNS → **Add** → choose record type → fill values exactly as above.
</details>

<details>
<summary><b>Cloudflare</b></summary>

DNS → **Add record** → A `@` → `76.76.21.21` → **Proxy status: DNS only** (grey cloud, NOT orange).
Add CNAME `www` → `cname.vercel-dns.com` → DNS only.
</details>

<details>
<summary><b>Truehost / WhoGoHost / DomainKing (Nigeria)</b></summary>

Open the cPanel DNS Zone Editor → **Add A Record** → Host `@` → Points to `76.76.21.21`.
Then **Add CNAME Record** → Host `www` → Points to `cname.vercel-dns.com`.
</details>

DNS usually propagates in **60 seconds**, sometimes up to an hour. Vercel auto-issues an SSL certificate the moment DNS resolves.

---

## 🔧 Power-user path — `deploy.sh`

If you'd rather automate the whole thing from the command line, I've included a one-shot script:

```bash
cd /app/website     # (or wherever you copied it)
./deploy.sh
```

The script asks you to log into `gh` and `vercel` once, then:
1. Creates the GitHub repo
2. Pushes the code
3. Creates the Vercel project
4. Sets the `BACKEND_URL` env var
5. Attaches the custom domain
6. Prints the exact DNS records to paste at your registrar

Run `REPO_NAME=my-repo DOMAIN=mydomain.com BACKEND_URL=https://my.api ./deploy.sh` to override defaults.

---

## ✅ Verification checklist (after DNS propagates)

```bash
# 1. Domain resolves to Vercel
dig +short maxtonautoz.com         # should return 76.76.21.21
dig +short www.maxtonautoz.com     # should return cname.vercel-dns.com

# 2. Site loads with HTTPS
curl -I https://maxtonautoz.com    # should return 200 OK with strict-transport-security

# 3. Contact form posts through (uses the Python serverless function)
curl -X POST https://maxtonautoz.com/api/contact \
  -H 'Content-Type: application/json' \
  -d '{"name":"Test","email":"test@example.com","topic":"general","message":"Hello"}'
# Expected: {"ok":true,"id":"msg_...","stored":<bool>,"emailed":<bool>}

# 4. Verify Python runtime cold-start (first call may take 1-2s, subsequent <200ms)
time curl -s https://maxtonautoz.com/api/contact     # GET = healthcheck
# Expected: {"ok":true,"endpoint":"contact","method":"POST"}
```

If step 3 returns `502` or `internal_error`, check **Vercel → Project → Logs** filtered to the `api/contact` function — the Python error trace will be there.

---

## 🆘 If you get stuck

- **Vercel build fails** → check the build log in the Vercel dashboard; usually it's a missing dependency or env var. Send me the log and I'll fix it.
- **Domain still doesn't resolve after 24h** → verify DNS records at <https://www.whatsmydns.net/#A/maxtonautoz.com>. If they don't show globally, the registrar didn't save them.
- **Contact form returns 502** → `BACKEND_URL` env var is not set, or is pointing at a URL that isn't reachable from Vercel.

Send me the specific error and I'll help diagnose. The site itself is production-ready — these last steps are purely an account/network thing only you can do.

</details>
