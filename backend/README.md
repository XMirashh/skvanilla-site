# SkVanilla Donate Backend (ЮKassa + Sync API)

Лёгкий Node.js-сервер, который связывает сайт `skvanilla.store`, платёжную систему **ЮKassa** и Minecraft-плагин **SkVanillaDonate**.

## 1. Быстрый запуск на VPS (Ubuntu/Debian)

```bash
# Установите Node.js 20+ (если ещё не установлен)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# Перейдите в папку backend и установите зависимости
cd backend
npm install

# Создайте файл настроек из примера
cp .env.example .env
nano .env
```

Заполните `.env`:
- `PLUGIN_API_KEY` — придумайте любой длинный секретный ключ (такой же укажите в `config.yml` плагина).
- `PUBLIC_BACKEND_URL` — домен вашего API (например `https://api.skvanilla.store`).
- `PAYMENT_MODE=test` — сначала для проверки всей связки без денег, потом поменяйте на `yookassa`.
- `YOOKASSA_SHOP_ID` и `YOOKASSA_SECRET_KEY` — из личного кабинета ЮKassa.

Запуск в фоне через `pm2`:
```bash
sudo npm i -g pm2
pm2 start server.js --name skvanilla-pay
pm2 save
pm2 startup
```

## 2. Подключение HTTPS через поддомен `api.skvanilla.store`
1. В **REG.RU** для домена `skvanilla.store` добавьте `A`-запись для поддомена `api` → **IP вашего VPS**.
2. На VPS поставьте **Caddy** (`sudo apt install -y caddy`) и пропишите в `/etc/caddy/Caddyfile`:
```caddy
api.skvanilla.store {
    reverse_proxy localhost:3000
}
```
`sudo systemctl reload caddy` — Caddy сам автоматически получит бесплатный SSL-сертификат!

## 3. Настройка Webhook в ЮKassa
В личном кабинете ЮKassa → **Интеграция → HTTP-уведомления** укажите URL:
```text
https://api.skvanilla.store/api/webhooks/yookassa
```
Отметьте события: `payment.succeeded` и `payment.canceled`.

## 4. Подключение на сайте (`config.js`)
В `D:\sculk-mc-site\config.js` включите:
```js
donateIntegration: {
  enabled: true,
  checkoutEndpoint: "https://api.skvanilla.store/api/checkout",
  notice: "После оплаты покупка автоматически выдаётся на сервере SkVanilla в течение 10 секунд."
}
```
