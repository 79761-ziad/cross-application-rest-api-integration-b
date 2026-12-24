#!/usr/bin/env bash

set -euo pipefail

APP_DIR="${APP_DIR:-$HOME/cross-application-rest-api-integration-b}"
BRANCH="${BRANCH:-main}"
HEALTH_URL="${HEALTH_URL:-http://127.0.0.1:3000/api/health}"

echo "==> Deploying branch '$BRANCH' in $APP_DIR"
cd "$APP_DIR"

if [ ! -f .env ]; then
  echo "ERROR: $APP_DIR/.env is missing. Create it once (see README -> Deployment on AWS EC2)." >&2
  exit 1
fi

echo "==> Fetching code"
git fetch --depth 1 origin "$BRANCH"
git reset --hard "origin/$BRANCH"
echo "    now at: $(git log -1 --format='%h %s')"

echo "==> Installing production dependencies"
npm ci --omit=dev --no-audit --no-fund

echo "==> Reloading app with PM2"
pm2 startOrReload ecosystem.config.js --update-env
pm2 save

echo "==> Health check"
for _ in $(seq 1 15); do
  if curl -fsS "$HEALTH_URL"; then
    echo
    echo "==> Deploy OK"
    exit 0
  fi
  sleep 2
done

echo "ERROR: app did not become healthy. Last logs:" >&2
pm2 logs marketplace-b --lines 40 --nostream >&2 || true
exit 1
