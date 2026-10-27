const db = require('../db');
const { bad, nowISO, num } = require('../util');

const ACTIVE_EXCLUDED = ['Draft', 'Cancelled'];
const affectsStock = (status) => !ACTIVE_EXCLUDED.includes(status);

/** Change a product's stock by `delta` (signed) and write the stock-history row. Never goes below zero. */
function applyStock(productId, delta, { type, reference = '', note = '', user = null }) {
  const p = db.products.find(productId);
  if (!p) return null;
  const balance = p.stock_qty + delta;
  if (balance < 0) throw bad(`Not enough stock for "${p.name}" (available ${p.stock_qty})`);
  db.products.update(p.id, { stock_qty: balance, updated_at: nowISO() });
  db.stock_movements.insert({
    created_at: nowISO(), product_id: p.id, sku: p.sku, product_name: p.name, type,
    qty: delta, balance_after: balance, reference, note,
    user_id: user ? user.id : 0, user_name: user ? user.name : 'System',
  });
  return balance;
}

/** Manual Stock In / Stock Out / set-to-count */
function adjust(user, { product_id, type, qty, note }) {
  const p = db.products.find(product_id);
  if (!p) throw bad('Product not found');
  const q = Math.floor(num(qty, NaN));
  if (!Number.isFinite(q) || q < 0 || (type !== 'SET' && q === 0)) throw bad('Enter a valid quantity');
  let delta;
  if (type === 'IN') delta = q;
  else if (type === 'OUT') delta = -q;
  else if (type === 'SET') delta = q - p.stock_qty;
  else throw bad('Unknown stock action');
  if (delta === 0) return p;
  applyStock(p.id, delta, { type: type === 'SET' ? 'ADJUST' : type, note, user, reference: type === 'SET' ? `Count set to ${q}` : '' });
  return db.products.find(p.id);
}

/** Per-product stock summary used by the Inventory screen and exports */
function summary() {
  const activeOrders = new Set(db.orders.where((o) => affectsStock(o.status)).map((o) => o.id));
  const sold = new Map();
  for (const it of db.order_items.rows) {
    if (activeOrders.has(it.order_id)) sold.set(it.product_id, (sold.get(it.product_id) || 0) + it.qty);
  }
  const received = new Map();
  for (const m of db.stock_movements.rows) {
    if (m.type === 'INITIAL' || m.type === 'IN') received.set(m.product_id, (received.get(m.product_id) || 0) + m.qty);
  }
  const cats = new Map(db.categories.rows.map((c) => [c.id, c.name]));
  return db.products.all().map((p) => ({
    id: p.id, sku: p.sku, name: p.name, brand: p.brand, category_id: p.category_id,
    category_name: cats.get(p.category_id) || '', active: p.active, min_stock: p.min_stock,
    total_in: received.get(p.id) || 0, sold: sold.get(p.id) || 0, available: p.stock_qty,
    status: p.stock_qty <= 0 ? 'out' : p.stock_qty <= p.min_stock ? 'low' : 'ok',
  }));
}

module.exports = { applyStock, adjust, summary, affectsStock };
