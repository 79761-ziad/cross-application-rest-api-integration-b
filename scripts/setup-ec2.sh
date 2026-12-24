#!/usr/bin/env bash
set -euo pipefail

REPO_URL="${1:-https://github.com/79761-ziad/cross-application-rest-api-integration-b.git}"
APP_DIR="$HOME/cross-application-rest-api-integration-b"

echo "==> 1/6 System packages"
sudo dnf install -y git nginx

echo "==> 2/6 Swap"
if ! grep -q /swapfile < <(swapon --show); then
  sudo dd if=/dev/zero of=/swapfile bs=1M count=1024 status=none
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
fi

echo "==> 3/6 Node.js 24 + PM2"
if [[ "$(node -v 2>/dev/null)" != v24* ]]; then
  curl -fsSL https://rpm.nodesource.com/setup_24.x | sudo bash -
  sudo dnf install -y nodejs
fi
sudo npm install -g pm2
node -v && npm -v && pm2 -v

echo "==> 4/6 Application code"
if [ ! -d "$APP_DIR/.git" ]; then
  git clone "$REPO_URL" "$APP_DIR"
fi

echo "==> 5/6 nginx (port 80 -> 3000)"
sudo cp "$APP_DIR/deploy/nginx.conf" /etc/nginx/conf.d/marketplace-b.conf
if ! sudo nginx -t 2>/dev/null; then
  sudo sed -i 's/ default_server//' /etc/nginx/conf.d/marketplace-b.conf
  sudo nginx -t
fi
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
