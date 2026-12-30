require("dotenv").config();
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const CATALOG = require("./catalog");
const store = require("./store");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const PAYMENT_MODE = (process.env.PAYMENT_MODE || "test").toLowerCase();
const PUBLIC_BACKEND_URL = (process.env.PUBLIC_BACKEND_URL || `http://localhost:${PORT}`).replace(/\/+$/, "");
const FRONTEND_URL = (process.env.FRONTEND_URL || "https://skvanilla.store").replace(/\/+$/, "");
const PLUGIN_API_KEY = process.env.PLUGIN_API_KEY || "CHANGE_ME_SUPER_SECRET_PLUGIN_KEY_12345";
const YOOKASSA_SHOP_ID = process.env.YOOKASSA_SHOP_ID || "";
const YOOKASSA_SECRET_KEY = process.env.YOOKASSA_SECRET_KEY || "";

// Парсинг промокодов из .env (например: SCULK10:10,START15:15)
function parsePromoCodes(raw) {
  const map = {};
  if (!raw) return map;
  for (const part of raw.split(",")) {
    const [code, pct] = part.split(":").map((s) => (s || "").trim());
    const num = Number(pct);
    if (code && num > 0 && num <= 90) {
      map[code.toUpperCase()] = num;
    }
  }
  return map;
}
const PROMO_MAP = parsePromoCodes(process.env.PROMO_CODES || "");

app.use(
  cors({
    origin: true,
    methods: ["GET", "POST", "OPTIONS"]
  })
);
app.use(express.json());

// Проверка API-ключа плагина
function requirePluginAuth(req, res, next) {
  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token || token !== PLUGIN_API_KEY) {
    return res.status(401).json({ error: "Unauthorized plugin key" });
  }
  next();
}

// Заголовок Basic Auth для ЮKassa API v3
function yooKassaAuthHeader() {
  return "Basic " + Buffer.from(`${YOOKASSA_SHOP_ID}:${YOOKASSA_SECRET_KEY}`).toString("base64");
}

// ===== 1. HEALTH CHECK =====
app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    mode: PAYMENT_MODE,
    server: "SkVanilla Donate Backend"
  });
});

// ===== 2. СОЗДАНИЕ ПЛАТЕЖА (вызывается с сайта skvanilla.store) =====
app.post("/api/checkout", async (req, res) => {
  try {
    const { nickname, email, promo, items } = req.body || {};

    if (!nickname || !/^[A-Za-z0-9_]{3,16}$/.test(String(nickname).trim())) {
      return res.status(400).json({ error: "Некорректный Minecraft-ник (3–16 символов)." });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: "Корзина пуста." });
    }

    // Пересчитываем корзину строго по серверному каталогу
    const normalizedItems = [];
    let subtotal = 0;

    for (const rawItem of items) {
      const catItem = CATALOG[rawItem?.id];
      if (!catItem) {
        return res.status(400).json({ error: `Неизвестный товар: ${rawItem?.id}` });
      }
      const rawQty = Math.floor(Number(rawItem?.qty) || 1);
      const qty = catItem.stackable
        ? Math.max(1, Math.min(catItem.maxQuantity, rawQty))
        : 1;

      const lineTotal = catItem.price * qty;
      subtotal += lineTotal;
      normalizedItems.push({
        id: catItem.id,
        name: catItem.name,
        unitPrice: catItem.price,
        qty,
        lineTotal
      });
    }

    // Применение промокода, если указан
    const cleanPromo = String(promo || "").trim().toUpperCase();
    const discountPercent = cleanPromo && PROMO_MAP[cleanPromo] ? PROMO_MAP[cleanPromo] : 0;
    const totalAmount = Math.max(1, Math.round(subtotal * (1 - discountPercent / 100) * 100) / 100);

    const orderId = `SKV-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const cleanNick = String(nickname).trim();
    const cleanEmail = String(email || "").trim();
    const description = `SkVanilla: ${normalizedItems.map((i) => (i.qty > 1 ? `${i.name} x${i.qty}` : i.name)).join(", ")} (${cleanNick})`.slice(0, 128);

    const order = store.createOrder({
      id: orderId,
      nickname: cleanNick,
      email: cleanEmail,
      promo: discountPercent ? cleanPromo : "",
      discountPercent,
      items: normalizedItems,
      amount: totalAmount,
      currency: "RUB",
      status: "PENDING", // PENDING -> PAID -> DELIVERED
      paymentMode: PAYMENT_MODE,
      paymentId: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    // РЕЖИМ 1: Тестовая оплата (для проверки сайта + плагина без реальных денег)
    if (PAYMENT_MODE !== "yookassa") {
      return res.json({
        orderId: order.id,
        amount: order.amount,
        checkoutUrl: `${PUBLIC_BACKEND_URL}/test-pay/${order.id}`
      });
    }

    // РЕЖИМ 2: Реальная ЮKassa API v3
    if (!YOOKASSA_SHOP_ID || !YOOKASSA_SECRET_KEY) {
      return res.status(500).json({ error: "На сервере не настроены ключи ЮKassa." });
    }

    const idempotenceKey = crypto.randomUUID();
    const yooPayload = {
      amount: {
        value: totalAmount.toFixed(2),
        currency: "RUB"
      },
      capture: true,
      confirmation: {
        type: "redirect",
        return_url: `${PUBLIC_BACKEND_URL}/pay-status/${order.id}`
      },
      description,
      metadata: {
        orderId: order.id,
        nickname: cleanNick
      }
    };

    const yooRes = await fetch("https://api.yookassa.ru/v3/payments", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: yooKassaAuthHeader(),
        "Idempotence-Key": idempotenceKey
      },
      body: JSON.stringify(yooPayload)
    });

    const yooData = await yooRes.json();
    if (!yooRes.ok || !yooData.confirmation?.confirmation_url) {
      console.error("[YooKassa Error]", yooData);
      return res.status(502).json({ error: "Не удалось создать платёж в ЮKassa." });
    }

    store.updateOrder(order.id, { paymentId: yooData.id });

    return res.json({
      orderId: order.id,
      amount: order.amount,
      checkoutUrl: yooData.confirmation.confirmation_url
    });
  } catch (err) {
    console.error("[Checkout Error]", err);
    return res.status(500).json({ error: "Внутренняя ошибка сервера оплаты." });
  }
});

// ===== 3. WEBHOOK ОТ ЮKASSA (уведомление об успешной оплате) =====
app.post("/api/webhooks/yookassa", async (req, res) => {
  try {
    const event = req.body?.event;
    const paymentObj = req.body?.object;
    const paymentId = paymentObj?.id;

    if (!paymentId) {
      return res.status(400).json({ error: "Missing payment id" });
    }

    // Всегда перепроверяем статус платежа напрямую в ЮKassa API (защита от поддельных вебхуков!)
    const verifyRes = await fetch(`https://api.yookassa.ru/v3/payments/${encodeURIComponent(paymentId)}`, {
      headers: { Authorization: yooKassaAuthHeader() }
    });
    if (!verifyRes.ok) {
      return res.status(400).json({ error: "Payment verification failed" });
    }
    const verified = await verifyRes.json();
    const orderId = verified.metadata?.orderId;
    const order = orderId ? store.getOrderById(orderId) : store.getOrderByPaymentId(paymentId);

    if (!order) {
      return res.status(404).json({ error: "Order not found" });
    }

    if (event === "payment.succeeded" && verified.status === "succeeded" && order.status === "PENDING") {
      store.updateOrder(order.id, { status: "PAID", paidAt: new Date().toISOString() });
      console.log(`[PAID] Order ${order.id} for ${order.nickname} (${order.amount} RUB)`);
    } else if (event === "payment.canceled" && order.status === "PENDING") {
      store.updateOrder(order.id, { status: "CANCELED" });
    }

    return res.json({ ok: true });
  } catch (err) {
    console.error("[Webhook Error]", err);
    return res.status(500).json({ error: "Webhook error" });
  }
});

// ===== 4. API ДЛЯ MINECRAFT-ПЛАГИНА (SkVanillaDonate) =====
app.get("/api/plugin/pending", requirePluginAuth, (req, res) => {
  const pending = store.getPaidUndeliveredOrders();
  res.json({ orders: pending });
});

app.post("/api/plugin/orders/:orderId/delivered", requirePluginAuth, (req, res) => {
  const order = store.getOrderById(req.params.orderId);
  if (!order) {
    return res.status(404).json({ error: "Order not found" });
  }
  const updated = store.updateOrder(order.id, {
    status: "DELIVERED",
    deliveredAt: new Date().toISOString()
  });
  console.log(`[DELIVERED] Order ${order.id} -> ${order.nickname}`);
  res.json({ ok: true, order: updated });
});

// ===== 5. ПРОВЕРКА СТАТУСА ЗАКАЗА =====
app.get("/api/orders/:orderId", (req, res) => {
  const order = store.getOrderById(req.params.orderId);
  if (!order) return res.status(404).json({ error: "Order not found" });
  res.json({
    id: order.id,
    nickname: order.nickname,
    amount: order.amount,
    status: order.status,
    items: order.items
  });
});

// ===== 6. ТЕСТОВАЯ СТРАНИЦА ОПЛАТЫ (только при PAYMENT_MODE=test) =====
app.get("/test-pay/:orderId", (req, res) => {
  if (PAYMENT_MODE !== "test") return res.status(404).send("Test mode disabled");
  const order = store.getOrderById(req.params.orderId);
  if (!order) return res.status(404).send("Заказ не найден");

  res.send(`<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Тестовая оплата — SkVanilla</title>
  <style>
    body { margin:0; min-height:100vh; display:grid; place-items:center; background:#03090c; color:#edf6f5; font-family:system-ui,sans-serif; padding:1rem; }
    .card { width:min(440px,100%); background:#0a1b22; border:1px solid rgba(0,232,208,.4); border-radius:20px; padding:2rem; box-shadow:0 20px 50px rgba(0,0,0,.6); }
    h1 { margin:0 0 .5rem; font-size:1.35rem; color:#45fff0; }
    .meta { color:#8ea9ad; font-size:.92rem; margin-bottom:1.2rem; }
    .price { font-size:1.8rem; font-weight:800; color:#ffd800; margin:1rem 0; }
    button { width:100%; padding:.9rem; border:0; border-radius:12px; font-weight:800; font-size:1rem; cursor:pointer; background:linear-gradient(180deg,#fff166,#ffd200); color:#15171e; }
    a { display:block; text-align:center; margin-top:.9rem; color:#8ea9ad; text-decoration:none; font-size:.9rem; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Тестовая касса SkVanilla</h1>
    <div class="meta">Заказ: <b>${order.id}</b><br/>Игрок: <b>${order.nickname}</b></div>
    <div class="price">${order.amount.toFixed(2)} ₽</div>
    <form method="POST" action="/test-pay/${order.id}/confirm">
      <button type="submit">Подтвердить тестовую оплату</button>
    </form>
    <a href="${FRONTEND_URL}#donate">Вернуться на сайт</a>
  </div>
</body>
</html>`);
});

app.post("/test-pay/:orderId/confirm", (req, res) => {
  if (PAYMENT_MODE !== "test") return res.status(404).send("Test mode disabled");
  const order = store.getOrderById(req.params.orderId);
  if (!order) return res.status(404).send("Заказ не найден");
  if (order.status === "PENDING") {
    store.updateOrder(order.id, { status: "PAID", paidAt: new Date().toISOString() });
    console.log(`[TEST PAID] Order ${order.id} for ${order.nickname}`);
  }
  res.redirect(`/pay-status/${order.id}`);
});

// ===== 7. СТРАНИЦА СТАТУСА ПОСЛЕ ОПЛАТЫ =====
app.get("/pay-status/:orderId", (req, res) => {
  const orderId = req.params.orderId;
  res.send(`<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Статус заказа — SkVanilla</title>
  <style>
    body { margin:0; min-height:100vh; display:grid; place-items:center; background:#03090c; color:#edf6f5; font-family:system-ui,sans-serif; padding:1rem; }
    .card { width:min(460px,100%); background:#0a1b22; border:1px solid rgba(0,232,208,.4); border-radius:20px; padding:2rem; text-align:center; }
    h1 { margin:0 0 .6rem; color:#45fff0; font-size:1.4rem; }
    .status { margin:1.1rem 0; padding:.85rem; border-radius:12px; background:rgba(0,232,208,.12); font-weight:700; }
    a { display:inline-block; margin-top:1rem; padding:.75rem 1.4rem; border-radius:12px; background:#00e8d0; color:#031517; text-decoration:none; font-weight:800; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Заказ ${orderId}</h1>
    <div class="status" id="st">Проверяем статус оплаты...</div>
    <a href="${FRONTEND_URL}">Вернуться на SkVanilla</a>
  </div>
  <script>
    async function check() {
      const r = await fetch('/api/orders/${orderId}');
      if (!r.ok) { document.getElementById('st').textContent = 'Заказ не найден'; return; }
      const o = await r.json();
      const map = {
        PENDING: '⏳ Ожидаем подтверждение оплаты...',
        PAID: '✅ Оплачено! Выдаём покупку на сервере ' + o.nickname + '...',
        DELIVERED: '🎉 Готово! Покупка успешно выдана на сервере SkVanilla!',
        CANCELED: '❌ Платёж отменён.'
      };
      document.getElementById('st').textContent = map[o.status] || o.status;
      if (o.status === 'PENDING' || o.status === 'PAID') setTimeout(check, 3000);
    }
    check();
  </script>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log(`SkVanilla Donate Backend запущен на порту ${PORT} (режим: ${PAYMENT_MODE})`);
});
