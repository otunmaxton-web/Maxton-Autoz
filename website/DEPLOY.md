# Maxton Autoz — Deploy in 5 Minutes

> **Important:** every command below runs on **YOUR computer**, not inside Emergent. I cannot run them for you because I don't have access to your GitHub, Vercel, or DNS accounts.

The Next.js project at `/app/website` is **already** git-initialised, lint-clean, and Vercel-ready. You only need to push it and connect a domain.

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

### 3. Set the backend URL
In the Vercel project → **Settings → Environment Variables**, add:

| Name | Value | Environment |
|------|-------|-------------|
| `BACKEND_URL` | `https://api.maxtonautoz.com` *(or your live FastAPI URL)* | Production |

Then **Settings → Deployments → Redeploy** the latest build so the env picks up.

> If you don't have a public FastAPI URL yet, deploy the backend separately (Render, Railway, Fly.io, or Vercel Functions) and put that URL here. Without this, the **contact form** won't reach your backend.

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

# 3. Contact form posts through
curl -X POST https://maxtonautoz.com/api/contact \
  -H 'Content-Type: application/json' \
  -d '{"name":"Test","email":"test@example.com","topic":"general","message":"Hello"}'
# Expected: {"ok":true,"id":"msg_..."}
```

If step 3 returns `502` or `network_error`, the `BACKEND_URL` env var on Vercel isn't pointing at a live FastAPI host. Deploy the backend first.

---

## 🆘 If you get stuck

- **Vercel build fails** → check the build log in the Vercel dashboard; usually it's a missing dependency or env var. Send me the log and I'll fix it.
- **Domain still doesn't resolve after 24h** → verify DNS records at <https://www.whatsmydns.net/#A/maxtonautoz.com>. If they don't show globally, the registrar didn't save them.
- **Contact form returns 502** → `BACKEND_URL` env var is not set, or is pointing at a URL that isn't reachable from Vercel.

Send me the specific error and I'll help diagnose. The site itself is production-ready — these last steps are purely an account/network thing only you can do.
