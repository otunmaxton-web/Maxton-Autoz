# Netlify Build Fix — "No url found for submodule path"

## What broke

Your repo `otunmaxton-web/Maxton-Autoz-Netlify` had `website-netlify` recorded as a **gitlink (submodule pointer)** instead of as regular files, but it had **no `.gitmodules` URL**. Netlify cloned the repo, tried to checkout the submodule, found no URL, and aborted with:

```
fatal: No url found for submodule path 'website-netlify' in .gitmodules
```

The cause: `/app/website-netlify/` had its own nested `.git/` folder. When the outer `/app` repo was pushed, git treated `website-netlify` as a separate submodule rather than including its files.

## What I just fixed (inside this container)

1. Removed the broken gitlink from `/app`'s git index — `git rm --cached website-netlify`
2. Deleted the nested `.git/` folders inside both `/app/website-netlify/` and `/app/website/` (the Vercel copy could have hit the same bug later)
3. Re-staged everything as **regular tracked files** — 41 files in `website-netlify/`, 43 in `website/`
4. Committed locally: `827bd8f Fix: unwind broken website-netlify submodule pointer into regular tracked files`
5. Verified: `git ls-files --stage | grep ^160000` is **empty** — no gitlinks remain. No `.gitmodules` file exists.

## What YOU need to do now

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
