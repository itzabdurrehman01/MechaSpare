#!/usr/bin/env bash
# Put MechaSpare online, or update it:   ./deploy.sh mechaspare.pk
# Safe to run again: it never overwrites your settings or data.
set -euo pipefail
cd "$(dirname "$0")"

SETTINGS=mechaspare-backend/.env.production
DOMAIN=${1:-}
# The address is remembered in .env, which docker compose reads by itself.
[ -n "$DOMAIN" ] || DOMAIN=$(sed -n 's/^DOMAIN=//p' .env 2>/dev/null || true)
if ! printf '%s' "$DOMAIN" | grep -qE '^([a-z0-9-]+\.)+[a-z]{2,}$|^localhost$'; then
  echo "Usage: ./deploy.sh your-domain.com   (no https://, lower case)" >&2
  exit 1
fi
export DOMAIN
touch .env
if grep -q '^DOMAIN=' .env; then sed -i "s/^DOMAIN=.*/DOMAIN=$DOMAIN/" .env; else echo "DOMAIN=$DOMAIN" >> .env; fi
compose() { docker compose -f docker-compose.prod.yml "$@"; }

# Compose needs the settings file to exist, even to build.
if [ ! -f "$SETTINGS" ]; then
  (umask 077; sed -E 's/^(NODE_ENV|PORT|MONGODB_URI|JWT_SECRET|FRONTEND_URL)=/# &/' mechaspare-backend/.env.example > "$SETTINGS")
fi

# One at a time, so a small server doesn't run out of memory.
compose build backend
compose build frontend

if ! grep -q '^JWT_SECRET=' "$SETTINGS"; then
  # base64 can spell a word the server refuses, so use hex.
  echo "JWT_SECRET=$(head -c 48 /dev/urandom | od -An -tx1 | tr -d ' \n')" >> "$SETTINGS"
fi
if ! grep -q '^VAPID_PUBLIC_KEY=' "$SETTINGS"; then
  compose run --rm --no-deps -T backend node -e '
    const k = require("web-push").generateVAPIDKeys();
    console.log(`VAPID_PUBLIC_KEY=${k.publicKey}\nVAPID_PRIVATE_KEY=${k.privateKey}`)' >> "$SETTINGS"
fi

compose up -d --wait
count() { compose exec -T mongo mongosh --quiet mechaspare --eval "db.$1.countDocuments($2)" | tr -dc '0-9'; }
# Only an empty shop gets the sample parts, so your own edits are never overwritten.
if [ "$(count spareparts '{}')" = 0 ]; then compose exec -T backend npm run --silent seed; fi

echo
echo "MechaSpare is running at https://$DOMAIN"
if [ "$(count users '{role:"admin"}')" = 0 ]; then
  echo "Next:"
  echo "  1. Make your admin account:"
  echo "     docker compose -f docker-compose.prod.yml exec backend npm run create-admin -- you@example.com \"Your Name\""
  echo "  2. Add your SMS and email settings:  nano $SETTINGS   then run ./deploy.sh again."
fi
