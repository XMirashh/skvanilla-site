const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "data");
const ORDERS_FILE = path.join(DATA_DIR, "orders.json");

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(ORDERS_FILE)) {
    fs.writeFileSync(ORDERS_FILE, "[]", "utf8");
  }
}

function readOrders() {
  ensureStore();
  try {
    return JSON.parse(fs.readFileSync(ORDERS_FILE, "utf8"));
  } catch {
    return [];
  }
}

function writeOrders(orders) {
  ensureStore();
  const tmpFile = `${ORDERS_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(orders, null, 2), "utf8");
  fs.renameSync(tmpFile, ORDERS_FILE);
}

function createOrder(order) {
  const orders = readOrders();
  orders.push(order);
  writeOrders(orders);
  return order;
}

function getOrderById(orderId) {
  return readOrders().find((o) => o.id === orderId) || null;
}

function getOrderByPaymentId(paymentId) {
  return readOrders().find((o) => o.paymentId === paymentId) || null;
}

function updateOrder(orderId, patch) {
  const orders = readOrders();
  const idx = orders.findIndex((o) => o.id === orderId);
  if (idx === -1) return null;
  orders[idx] = { ...orders[idx], ...patch, updatedAt: new Date().toISOString() };
  writeOrders(orders);
  return orders[idx];
}

function getPaidUndeliveredOrders() {
  return readOrders().filter((o) => o.status === "PAID");
}

module.exports = {
  createOrder,
  getOrderById,
  getOrderByPaymentId,
  updateOrder,
  getPaidUndeliveredOrders
};
