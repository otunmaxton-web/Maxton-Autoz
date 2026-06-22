#!/usr/bin/env bash
# Maxton Autoz — one-shot deploy helper.
# Run this on YOUR LOCAL MACHINE (not inside this container).
# It will: (1) push /app/website to a new GitHub repo, (2) deploy it to Vercel,
#         (3) connect maxtonautoz.com once you add DNS records at your registrar.
#
# Prereqs (install once):
#   - gh:    brew install gh           (or https://cli.github.com)
#   - vercel: npm i -g vercel          (or yarn global add vercel)
#
# Usage:
#   cp -r /app/website ~/maxton-autoz-website   # copy the project to your laptop
#   cd ~/maxton-autoz-website
#   chmod +x deploy.sh
#   ./deploy.sh
#
set -euo pipefail

REPO_NAME="${REPO_NAME:-maxton-autoz-website}"
DOMAIN="${DOMAIN:-maxtonautoz.com}"
MONGODB_URI="${MONGODB_URI:-}"
SENDGRID_API_KEY="${SENDGRID_API_KEY:-}"
SENDGRID_FROM_EMAIL="${SENDGRID_FROM_EMAIL:-}"

echo "==> Step 1/5  Authenticate GitHub & Vercel"
gh auth status >/dev/null 2>&1 || gh auth login
vercel whoami >/dev/null 2>&1 || vercel login

echo "==> Step 2/5  Create GitHub repo and push"
if [ ! -d .git ]; then
  git init -b main
  git add -A && git commit -m "Initial commit"
fi
gh repo create "$REPO_NAME" --public --source=. --remote=origin --push

echo "==> Step 3/5  Link & deploy to Vercel (production)"
vercel link --yes --project "$REPO_NAME" >/dev/null 2>&1 || true
[ -n "$MONGODB_URI" ] && vercel env add MONGODB_URI production <<< "$MONGODB_URI" || true
[ -n "$SENDGRID_API_KEY" ] && vercel env add SENDGRID_API_KEY production <<< "$SENDGRID_API_KEY" || true
[ -n "$SENDGRID_FROM_EMAIL" ] && vercel env add SENDGRID_FROM_EMAIL production <<< "$SENDGRID_FROM_EMAIL" || true
vercel --prod --yes

echo "==> Step 4/5  Attach custom domain"
vercel domains add "$DOMAIN" || true
vercel alias set "$(vercel ls --json 2>/dev/null | head -1 | awk -F'\"' '{print $4}')" "$DOMAIN" || true

echo "==> Step 5/5  Show DNS records to add at your registrar"
echo
echo "  Add these DNS records at your domain registrar for $DOMAIN :"
echo
echo "    Type   Name   Value                 TTL"
echo "    ----   ----   -------------------   ----"
echo "    A      @      76.76.21.21           3600"
echo "    CNAME  www    cname.vercel-dns.com  3600"
echo
echo "Once DNS propagates (60s–60min), https://$DOMAIN will be live."
echo "All set 🚀"
