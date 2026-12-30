#!/usr/bin/env bash
set -e

echo "=== Установка SkVanilla Donate Backend ==="

# 1. Node.js 20 + Caddy (авто-HTTPS)
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

if ! command -v caddy >/dev/null 2>&1; then
  apt-get update -y
  apt-get install -y debian-keyring debian-archive-keyring apt-transport-https curl gnupg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  apt-get update -y
  apt-get install -y caddy
fi

# 2. Зависимости и .env
cd /root/skvanilla-backend
npm install --omit=dev

if [ ! -f .env ]; then
  cp .env.example .env
  RAND_KEY=$(openssl rand -hex 20)
  sed -i "s|PUBLIC_BACKEND_URL=.*|PUBLIC_BACKEND_URL=https://api.skvanilla.store|" .env
  sed -i "s|PLUGIN_API_KEY=.*|PLUGIN_API_KEY=${RAND_KEY}|" .env
  echo ""
  echo ">>> Сгенерирован PLUGIN_API_KEY: ${RAND_KEY}"
  echo ">>> Сохрани его — он понадобится для plugins/SkVanillaDonate/config.yml"
fi

# 3. Запуск через PM2
if ! command -v pm2 >/dev/null 2>&1; then
  npm install -g pm2
fi

pm2 delete skvanilla-pay >/dev/null 2>&1 || true
pm2 start server.js --name skvanilla-pay
pm2 save
pm2 startup systemd -u root --hp /root >/dev/null 2>&1 || true

# 4. Настройка HTTPS на api.skvanilla.store через Caddy
cat << 'EOF' > /etc/caddy/Caddyfile
api.skvanilla.store {
    reverse_proxy localhost:3000
}
EOF

systemctl enable caddy
systemctl restart caddy

echo ""
echo "=== ГОТОВО! ==="
echo "Проверь в браузере: https://api.skvanilla.store/api/health"
