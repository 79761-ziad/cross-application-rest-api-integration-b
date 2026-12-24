#!/usr/bin/env bash

set -euo pipefail

REPO_URL="${1:-https://github.com/79761-ziad/cross-application-rest-api-integration-b.git}"
APP_DIR="$HOME/marketplace-b"

echo "==> 1/6 System packages"
sudo apt-get update -y
sudo apt-get install -y git nginx curl ca-certificates

echo "==> 2/6 Swap (t3.micro has only 1 GB RAM; npm install needs headroom)"
if ! grep -q /swapfile < <(swapon --show); then
  sudo fallocate -l 1G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
fi

echo "==> 3/6 Node.js 22 + PM2"
if [[ "$(node -v 2>/dev/null)" != v22* ]]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
sudo npm install -g pm2
node -v && npm -v && pm2 -v

echo "==> 4/6 Application code"
if [ ! -d "$APP_DIR/.git" ]; then
  git clone "$REPO_URL" "$APP_DIR"
fi

echo "==> 5/6 nginx (port 80 -> 3000)"
sudo cp "$APP_DIR/deploy/nginx.conf" /etc/nginx/sites-available/marketplace-b
sudo ln -sf /etc/nginx/sites-available/marketplace-b /etc/nginx/sites-enabled/marketplace-b
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx

echo "==> 6/6 PM2 on boot"
sudo env PATH="$PATH" pm2 startup systemd -u "$USER" --hp "$HOME" >/dev/null
pm2 save --force >/dev/null 2>&1 || true

cat <<EOF

Setup done. Next (from your Mac, see README):
  1. Copy your .env and firebase-service-account.json into $APP_DIR
  2. Run the first deploy:  bash $APP_DIR/scripts/deploy.sh
EOF
