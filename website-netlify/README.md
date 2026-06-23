# Maxton Autoz — Marketing Website (Netlify Edition)

A Next.js 14 + TypeScript + Tailwind marketing site for **Maxton Autoz**, pre-configured for **one-click deploy to Netlify**.

Identical UI/UX to the Vercel edition — the only differences are:
- `netlify.toml` instead of `vercel.json`
- `netlify/functions/contact.mts` (TypeScript Netlify Function) instead of `api/contact.py` (Vercel Python function)
- `mongodb` Node driver instead of `pymongo`

## 🚀 One-click deploy

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/YOUR-USERNAME/maxton-autoz-website-netlify)

Replace `YOUR-USERNAME` with your GitHub handle once the repo is pushed. Until then, follow the manual path below.

---

## 5-minute manual deploy

### 1. Push to GitHub
```bash
cd /app/website-netlify
git init -b main
git add -A && git commit -m "Initial: Maxton Autoz (Netlify edition)"
git remote add origin git@github.com:YOUR-USERNAME/maxton-autoz-website-netlify.git
git push -u origin main
```

### 2. Connect to Netlify
1. Go to **<https://app.netlify.com/start>**
2. Click **Import from Git** → **GitHub**
3. Select `maxton-autoz-website-netlify`
4. **Build settings are auto-detected from `netlify.toml`** — just click **Deploy site**
5. First build takes ~2 min, subsequent deploys ~30s

Netlify auto-installs the `@netlify/plugin-nextjs` plugin and handles SSR + ISR + image optimization out of the box.

### 3. Environment variables (optional but recommended)
In **Netlify → Site settings → Environment variables**, add any of these you have:

| Variable | Value | Notes |
|---|---|---|
| `MONGODB_URI` | `mongodb+srv://user:pw@cluster.mongodb.net/` | enables contact form persistence |
| `MONGODB_DB` | `maxton_autoz` | default if omitted |
| `SENDGRID_API_KEY` | `SG.xxx...` | enables email notification |
| `SENDGRID_FROM_EMAIL` | `noreply@maxtonautoz.com` | verified SendGrid sender |
| `CONTACT_TO_EMAIL` | `hello@maxtonautoz.com` | submissions inbox |

Then **Deploys → Trigger deploy → Clear cache and deploy** so the env picks up.

Without any of these, submissions still work — they just log to **Netlify → Functions → contact → Logs**.

### 4. Custom domain `maxtonautoz.com`
1. **Site settings → Domain management → Add custom domain** → `maxtonautoz.com`
2. Netlify shows you DNS records to add at your registrar:
   - `A    @     75.2.60.5`
   - `CNAME www  YOUR-SITE-NAME.netlify.app`
3. Add the records at your registrar → Netlify auto-issues SSL within ~60 s of propagation
4. Toggle **Force HTTPS** under Domain management

---

## Local development

```bash
cd /app/website-netlify
yarn install
yarn dev          # http://localhost:4000

# To run with Netlify Functions locally (recommended for contact form testing):
yarn global add netlify-cli
netlify dev       # http://localhost:8888
```

`netlify dev` proxies through the Netlify edge so `/api/contact` resolves to the function, mirroring production.

## Project structure
```
/app/website-netlify
├─ app/                       # Next.js App Router pages
├─ components/               # 15 marketing components
├─ netlify/
│  └─ functions/
│     └─ contact.mts        # TypeScript Netlify Function (replaces api/contact.py)
├─ public/                   # logo.png, founder-clean.jpg, etc.
├─ netlify.toml              # Netlify build + redirect + headers config
├─ next.config.mjs
├─ package.json              # includes @netlify/plugin-nextjs, mongodb driver
└─ tailwind.config.js
```

## Verification (after first deploy)
```bash
# 1. Site loads with HTTPS
curl -I https://YOUR-SITE-NAME.netlify.app

# 2. Contact form posts through to the Netlify Function
curl -X POST https://YOUR-SITE-NAME.netlify.app/api/contact \
  -H 'Content-Type: application/json' \
  -d '{"name":"Test","email":"t@x.com","topic":"general","message":"Hello from Netlify"}'
# Expected: {"ok":true,"id":"msg_...","stored":<bool>,"emailed":<bool>}

# 3. Healthcheck (GET on the same endpoint)
curl https://YOUR-SITE-NAME.netlify.app/api/contact
# Expected: {"ok":true,"endpoint":"contact","method":"POST"}
```

## Why this version instead of Vercel?
- **Netlify Forms** — if you'd rather skip the Function entirely, add `data-netlify="true"` to ContactSection's `<form>` and Netlify handles submissions natively (collected in Netlify dashboard → Forms). I kept the Function approach so you still own the data + can wire MongoDB + SendGrid.
- **DNS / domain UX** — Netlify's domain management is slightly more forgiving than Vercel's for non-standard registrars.
- **Build minutes** — Netlify's free tier gives 300 build min/mo (Vercel: 100 hobby exec / 6,000 build min on hobby plan). For a low-traffic marketing site, either works.
- **Function cold starts** — Netlify TS functions warm in ~50ms (vs Vercel Python ~1-2 s on first call).

Use whichever your team is already paying for. Both deploy targets stay byte-identical in the page output.
