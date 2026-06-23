# Netlify Build Fix — Common Errors & Solutions

## Error 1: "No url found for submodule path"

### What broke
Your repo had `website-netlify` recorded as a **gitlink (submodule pointer)** instead of as regular files, but it had **no `.gitmodules` URL**. Netlify cloned the repo, tried to checkout the submodule, found no URL, and aborted with:

```
fatal: No url found for submodule path 'website-netlify' in .gitmodules
```

The cause: `/app/website-netlify/` had its own nested `.git/` folder. When the outer `/app` repo was pushed, git treated `website-netlify` as a separate submodule rather than including its files.

### Fix applied (commits `827bd8f` + `9367f56`)
1. Removed the broken gitlink from `/app`'s git index — `git rm --cached website-netlify`
2. Deleted the nested `.git/` folders inside both `/app/website-netlify/` and `/app/website/`
3. Re-staged everything as **regular tracked files** — 40 files in `website-netlify/`, 43 in `website/`
4. Verified: `git ls-files --stage | grep ^160000` is **empty** — no gitlinks remain.

---

## Error 2: Deploy succeeds but homepage returns 404 "Page not found"

### What broke
`netlify.toml` had `publish = ".next"` set manually. With `@netlify/plugin-nextjs`, you must **never** set `publish` — the plugin owns the output directory and routes SSR/static pages through Netlify Functions automatically. Setting it overrides the plugin and serves only the empty asset directory → 404 on every route.

Symptom: site loads to Netlify's generic "Page not found" page on `/`.

### Fix applied
Rewrote `netlify.toml` (no `publish` line, no `framework` line — let the plugin auto-detect everything):

```toml
[build]
  command = "yarn build"
  functions = "netlify/functions"

[build.environment]
  NODE_VERSION = "20"
  NEXT_TELEMETRY_DISABLED = "1"

[[plugins]]
  package = "@netlify/plugin-nextjs"

[[redirects]]
  from = "/api/contact"
  to = "/.netlify/functions/contact"
  status = 200
  force = true
```

Verified locally with `yarn build`: 7 static pages generated (`/`, `/become-a-pro`, `/contact`, `/faq`, `/_not-found`). Build completes in 16 s.

### Action required
**Re-push to GitHub** — Netlify will auto-rebuild on the new commit and serve the homepage at `/`. The same Netlify URL (`https://lucent-heliotrope-825a54.netlify.app`) will start working within 2 min of the push.

---

## After the next push — verify

```bash
curl -I https://lucent-heliotrope-825a54.netlify.app/
# Expected: HTTP/2 200 (not 404)

curl https://lucent-heliotrope-825a54.netlify.app/api/contact
# Expected: {"ok":true,"endpoint":"contact","method":"POST"}

curl -X POST https://lucent-heliotrope-825a54.netlify.app/api/contact \
  -H 'Content-Type: application/json' \
  -d '{"name":"Test","email":"t@x.com","topic":"general","message":"Hello from Netlify"}'
# Expected: {"ok":true,"id":"msg_...","stored":false,"emailed":false}
```

If a NEW error shows up after the next deploy, paste the Netlify build log and I'll fix it.

---

## Quick checklist for clean Netlify + Next.js deploys

- [x] No nested `.git/` folders inside the project directory
- [x] No `publish = ".next"` in `netlify.toml`
- [x] `@netlify/plugin-nextjs` listed in `devDependencies` AND in `netlify.toml [[plugins]]`
- [x] `NODE_VERSION = "20"` (default Netlify Node is too old for Next.js 14 sometimes)
- [x] Base directory set in Netlify UI if repo has the project in a subfolder
- [x] Functions live in `netlify/functions/` (or wherever `functions` in `netlify.toml` points)


### Option A — Push from Emergent IDE (easiest)
1. Click the **"Push to GitHub"** button in the top-right of this Emergent IDE
2. Point it at the same repo (`otunmaxton-web/Maxton-Autoz-Netlify`)
3. The fixed commit `827bd8f` will overwrite the broken state
4. Netlify will auto-detect the new commit and trigger a fresh build

### Option B — Push from terminal (if you cloned the repo locally)
```bash
# inside YOUR local clone of Maxton-Autoz-Netlify (or otunmaxton-web/<other-repo>):
git pull --rebase

# If your local clone still has the broken submodule:
git rm --cached website-netlify
git submodule deinit -f website-netlify 2>/dev/null || true
rm -rf .gitmodules .git/modules/website-netlify

# Then re-add the project files (copy /app/website-netlify/* into website-netlify/):
git add website-netlify
git commit -m "Replace broken submodule with actual files"
git push origin main
```

### Option C — Nuclear (cleanest, recommended if Option A doesn't work)
The simplest reset: **delete the existing repo and push fresh.**
1. GitHub → `otunmaxton-web/Maxton-Autoz-Netlify` → Settings → Danger Zone → **Delete this repository**
2. Create a fresh repo with the same name → `otunmaxton-web/Maxton-Autoz-Netlify`
3. From your terminal:
   ```bash
   cd /tmp && rm -rf netlify-push
   # Copy ONLY the website-netlify project content (no parent dirs):
   cp -r /path/to/website-netlify netlify-push
   cd netlify-push
   git init -b main
   git add -A
   git commit -m "Initial: Maxton Autoz Netlify deploy"
   git remote add origin https://github.com/otunmaxton-web/Maxton-Autoz-Netlify.git
   git push -u origin main
   ```
4. In Netlify → reconnect the repo → it'll build cleanly.

> **Important Netlify setting:** if your repo's root is the `Maxton-Autoz-Netlify` repo and the project files sit directly at the root (Option C above), leave **Base directory blank**. If you push `/app` (which contains `website-netlify/` as a subfolder), then in Netlify → Site settings → Build & deploy → **Base directory = `website-netlify`**.

## After the next push — verify

Once Netlify rebuilds you should see:
```
✓ Cloning repository
✓ Installing dependencies
✓ Running yarn build
✓ Site is live at https://<your-site>.netlify.app
```

No more "submodule" line. If it still fails, paste the new error log and I'll debug.
