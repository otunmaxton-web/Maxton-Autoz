# Maxton Autoz — Marketing Website

A separate Next.js 14 + TypeScript + Tailwind CSS marketing website for **Maxton Autoz**, the premium Nigerian roadside assistance & on-demand mechanic platform.

Brand identity: silver-on-navy **Maxton Autoz & Services** logo (`/public/logo.png`), Navy `#0A2540` + White palette, Plus Jakarta Sans + Inter typography, Lucide icons.

---

## 🚀 Deploy to Vercel (5 minutes)

This project is **production-ready for Vercel** out-of-the-box. `vercel.json` and `next.config.mjs` are pre-configured.

### Step 1 — Push to GitHub
```bash
cd /app/website
git init && git add -A && git commit -m "Initial: Maxton Autoz marketing site"
git branch -M main
git remote add origin git@github.com:YOUR_USER/maxton-autoz-website.git
git push -u origin main
```

> If this folder lives inside a larger monorepo at `/app/website`, that's fine — Vercel supports root directory configuration. Step 2 below covers it.

### Step 2 — Import into Vercel
1. Go to **<https://vercel.com/new>** → "Import Git Repository" → pick the repo you just pushed.
2. If this is a monorepo, set **Root Directory = `website`** (or `/app/website` depending on your repo layout).
3. **Framework Preset:** `Next.js` (auto-detected).
4. **Build command:** `yarn build` (default — already in `vercel.json`).
5. **Install command:** `yarn install`.
6. **Output directory:** leave default (`.next`).

### Step 3 — Environment variables
In **Project Settings → Environment Variables**, add:

| Key | Value | Where used |
|---|---|---|
| `BACKEND_URL` | `https://your-fastapi-host.example.com` | `app/api/contact/route.ts` |

> The contact form on the website POSTs to `/api/contact` (Next.js route handler), which forwards to your FastAPI backend at `BACKEND_URL/api/contact`. If you don't set this, it falls back to `http://localhost:8001` (only useful for local dev).

### Step 4 — Custom domain
Project Settings → **Domains** → add `maxtonautoz.com` (or your domain). Vercel auto-issues SSL via Let's Encrypt within seconds.

### Step 5 — Click Deploy 🎉
First build takes ~60-90 seconds. Subsequent pushes to `main` auto-deploy.

### One-click button (after pushing to GitHub)
Replace `YOUR_USER/REPO` below and paste into your GitHub README:
```
[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FYOUR_USER%2FREPO&project-name=maxton-autoz-website&framework=nextjs&root-directory=website&env=BACKEND_URL&envDescription=URL+of+the+Maxton+FastAPI+backend+for+the+contact+form)
```

---

## ✉️ Contact form (wired to FastAPI)

```
ContactSection.tsx  ─POST─►  Next /api/contact  ─POST─►  FastAPI /api/contact  ─►  MongoDB.contact_messages
                                                                ▲
                                                                └── optionally fan-out via SendGrid if SENDGRID_API_KEY set
```

- **Frontend** (`components/ContactSection.tsx`): client-side form, optimistic states, inline error feedback.
- **Next.js route** (`app/api/contact/route.ts`): server-side, never exposes the backend URL to the browser.
- **FastAPI endpoint** (`/app/backend/server.py`, `POST /api/contact`): pydantic validation, MongoDB insert, optional SendGrid notification.

Tested end-to-end:
```bash
curl -X POST https://your-site.vercel.app/api/contact \
  -H 'Content-Type: application/json' \
  -d '{"name":"Test","email":"t@x.com","topic":"general","message":"Hello"}'
# → {"ok":true,"id":"msg_..."}
```

To enable email notifications, set `SENDGRID_API_KEY` + `SENDGRID_FROM_EMAIL` env vars on the backend. Without them, submissions are stored in `db.contact_messages` and printed to `backend.err.log`.

---

## 🎨 Real content (swap when ready)

The site ships with professional placeholder content — easy to replace as real data lands.

| What | File | Variable |
|---|---|---|
| Service names + ₦ prices | `components/Services.tsx` | `SERVICES` |
| Pricing plans | `components/Membership.tsx` | `PLANS` |
| Stats counters | `components/Stats.tsx` | `STATS` |
| Testimonials | `components/Testimonials.tsx` | `TESTIMONIALS` |
| FAQs | `components/Faq.tsx` | `FAQS` |
| Cities | `components/Coverage.tsx` | `CITIES` |
| Trust strip | `components/Marquee.tsx` | `ITEMS` |
| Phone / email / address | `components/Footer.tsx` + `components/ContactSection.tsx` | inline |
| Hero / Section photography | inline `<Image src=…>` in `Hero.tsx`, `HowItWorks.tsx`, `BecomeProTeaser.tsx`, `Coverage.tsx` | swap URLs |
| Logo | `public/logo.png` | replace file |

**Partner logos** — not currently rendered. To add a "Trusted by" strip (e.g., insurance partners, dealerships):
1. Drop monochrome SVG logos into `public/partners/*.svg`
2. Create `components/Partners.tsx` rendering them in a flex row
3. Insert `<Partners />` between `<Marquee />` and `<Services />` in `app/page.tsx`.

---

## File layout
```
/app/website
├── app/
│   ├── layout.tsx, page.tsx, globals.css
│   ├── become-a-pro/page.tsx
│   ├── faq/page.tsx
│   ├── contact/page.tsx
│   └── api/contact/route.ts   ← Next.js route handler → FastAPI
├── components/                ← 14 marketing components
├── public/
│   └── logo.png               ← Real Maxton Autoz & Services logo
├── tailwind.config.js
├── next.config.mjs
├── vercel.json                ← Vercel build config
└── package.json
```

## Local dev
```bash
cd /app/website
yarn install
yarn dev          # http://localhost:4000
```
Supervisor (already configured) runs it in the background. `sudo supervisorctl restart website` after edits.

## Production build
```bash
yarn build && yarn start    # http://localhost:4000
```

## Known constraints
- Port 4000 is **internal-only** in this preview environment (Emergent ingress exposes only port 3000). Deploy to Vercel for a public live URL.
- App Store / Play badges link to `#` — replace with real store URLs in `components/DownloadCta.tsx`.
- Images load from Unsplash/Pexels CDNs (whitelisted in `next.config.mjs`) — for production, mirror them to your own CDN.
