# Maxton Autoz — Marketing Website

A separate Next.js 14 + TypeScript + Tailwind CSS marketing website for **Maxton Autoz**, the premium roadside assistance & on-demand mechanic platform.

Built to match the app's banking-grade brand (Navy `#0A2540` + White, Plus Jakarta Sans display + Inter body, Lucide icons), with marketing-grade photography & motion.

---

## Stack
- **Next.js 14.2** (App Router, RSC, static export-friendly)
- **React 18.3**
- **TypeScript 5**
- **Tailwind CSS 3.4** (custom theme tokens)
- **Lucide React** (icon system)
- **Google Fonts** (Inter + Plus Jakarta Sans, self-served via `<link>`)

## File layout
```
/app/website
├── app/
│   ├── layout.tsx               # Root layout — Header + Footer wrap
│   ├── page.tsx                 # Home — composes 13 marketing sections
│   ├── globals.css              # Tailwind base + utility tokens
│   ├── become-a-pro/page.tsx    # Provider acquisition page
│   ├── faq/page.tsx             # FAQ help-center
│   └── contact/page.tsx         # Contact form + details
├── components/
│   ├── Header.tsx               # Sticky responsive nav + mobile drawer
│   ├── Footer.tsx               # Footer with sitemap, contact, social
│   ├── Logo.tsx
│   ├── Hero.tsx                 # Full-bleed photo hero + dispatch card
│   ├── Marquee.tsx              # Trust-strip auto-scrolling tags
│   ├── Services.tsx             # 6-card service grid with badges
│   ├── HowItWorks.tsx           # 4-step accordion with photo testimonial
│   ├── WhyMaxton.tsx            # 6-reason value-prop grid
│   ├── Stats.tsx                # Navy stats band
│   ├── Membership.tsx           # 3-tier pricing (Free / Premium / Fleet)
│   ├── BecomeProTeaser.tsx      # Provider acquisition card
│   ├── Testimonials.tsx         # 3-quote review cards
│   ├── Coverage.tsx             # Cities grid + Lagos photo
│   ├── Faq.tsx                  # 8-question accordion (client)
│   ├── ContactSection.tsx       # Form + contact details (client)
│   └── DownloadCta.tsx          # App-store download + phone mockup
├── tailwind.config.js
├── next.config.mjs
└── package.json
```

## Local dev

```bash
cd /app/website
yarn install
yarn dev          # http://localhost:4000
```

The dev server runs on port **4000** (configured in `package.json` `dev` script) so it doesn't conflict with the Expo app on port 3000.

A supervisor program `website` is registered (`/etc/supervisor/conf.d/website.conf`) and auto-starts the dev server in the background.

```bash
sudo supervisorctl status website
sudo supervisorctl restart website
tail -f /var/log/supervisor/website.out.log
```

## Production build

```bash
cd /app/website
yarn build
yarn start        # http://localhost:4000
```

## Deploy

### Vercel (recommended — one-click)
1. Push `/app/website` to GitHub as its own repo (or use the same repo with `Root Directory = /app/website`).
2. Import in Vercel → it auto-detects Next.js → click Deploy.
3. Add a custom domain (e.g. `maxtonautoz.com`).

### Netlify / Cloudflare Pages
Both natively support Next.js 14 App Router. Set build command `yarn build`, output `.next`.

### Self-hosted Docker
```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package.json yarn.lock ./
RUN yarn install --frozen-lockfile
COPY . .
RUN yarn build
EXPOSE 4000
CMD ["yarn", "start"]
```

## Sections rendered on `/` (home)
1. **Hero** — full-bleed luxury-car-at-night photo, headline "Stranded? We're on our way — in 15 minutes.", live dispatch card mock
2. **Marquee** — auto-scrolling trust strip
3. **Services** — 6 service cards (Tow / Mechanic / Battery / Tire / Lockout / Rental) with flat NGN pricing
4. **How it works** — 4 steps + portrait of a driver mid-rescue + customer testimonial overlay
5. **Why Maxton** — 6 value-prop tiles
6. **Stats** — 10,800+ rescues / 15 min ETA / 4.9★ / 24/7
7. **Membership** — Free / Premium ₦4,999 / Fleet (custom) pricing tiles
8. **Become a Pro teaser** — full-photo CTA card with earnings stats
9. **Testimonials** — 3 reviews from Lagos drivers
10. **Coverage** — Lagos skyline + cities expansion grid
11. **FAQ** — 8-question accordion
12. **Contact** — form + dispatch hotline / HQ details
13. **Download CTA** — App Store + Google Play badges + phone mockup

## Tweak content
- **Service prices / names** — `components/Services.tsx` (SERVICES array)
- **Plans** — `components/Membership.tsx` (PLANS array)
- **Cities** — `components/Coverage.tsx` (CITIES array)
- **FAQs** — `components/Faq.tsx` (FAQS array)
- **Testimonials** — `components/Testimonials.tsx` (TESTIMONIALS array)
- **Stats** — `components/Stats.tsx` (STATS array)
- **Footer links / contact** — `components/Footer.tsx`

## Wire contact form to your backend
The `ContactSection` form currently simulates a submission with a 800ms delay. To hook it to the Maxton FastAPI backend (`/app/backend/server.py`), add an API route inside the website (e.g. `app/api/contact/route.ts`) that forwards `POST` to your backend.

## Brand tokens (Tailwind)
```js
navy:        "#0A2540"  // primary brand
navy.deep:   "#061A30"
navy.soft:   "#E6ECF3"  // primary-tint backdrop
ember:       "#D03A2D"  // emergency accent
ink.50–900:  warm cool-gray scale used for text + borders
```

## Notes / Known gotchas
- **Port 3000 is taken by the Expo app.** This website runs on **4000**. The Emergent ingress only exposes 3000 publicly — to give your stakeholders a live preview, deploy to Vercel (5-minute setup).
- **Images** are loaded directly from Unsplash/Pexels CDNs (whitelisted in `next.config.mjs` `remotePatterns`). For production, consider uploading them to your own CDN / using `next/image` with local files.
- **Contact form is mocked** — wire to your backend or use a service like Resend / FormSubmit / Netlify Forms before launch.
- **App Store badges link to `#`** — replace with your real store URLs.
