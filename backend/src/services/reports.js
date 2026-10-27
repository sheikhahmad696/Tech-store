const db = require('../db');
const inventory = require('./inventory');
const { round2, localDate, localMonth, weekStart, addDays } = require('../util');

const isSale = (o) => !['Draft', 'Cancelled'].includes(o.status);

function ordersBetween(from, to, { onlySales = true } = {}) {
  return db.orders.where((o) => {
    if (onlySales && !isSale(o)) return false;
    const d = localDate(o.created_at);
    return (!from || d >= from) && (!to || d <= to);
  });
}

function itemsOf(orders) {
  const ids = new Map(orders.map((o) => [o.id, o]));
  return db.order_items.rows.filter((i) => ids.has(i.order_id)).map((i) => ({ ...i, order: ids.get(i.order_id) }));
}

const sum = (arr, f) => round2(arr.reduce((s, x) => s + f(x), 0));

function sales({ from, to, group = 'day' }) {
  const orders = ordersBetween(from, to);
  const keyOf = (o) => {
    const d = localDate(o.created_at);
    return group === 'month' ? d.slice(0, 7) : group === 'week' ? weekStart(d) : d;
  };
  const map = new Map();
  for (const o of orders) {
    const k = keyOf(o);
    const r = map.get(k) || { period: k, orders: 0, subtotal: 0, discount: 0, tax: 0, total: 0, paid: 0 };
    r.orders += 1; r.subtotal += o.subtotal; r.discount += o.total_discount; r.tax += o.tax_amount; r.total += o.grand_total; r.paid += o.paid_amount;
    map.set(k, r);
  }
  const rows = [...map.values()].sort((a, b) => a.period.localeCompare(b.period)).map((r) => ({
    ...r, subtotal: round2(r.subtotal), discount: round2(r.discount), tax: round2(r.tax), total: round2(r.total), paid: round2(r.paid),
    period: group === 'week' ? `${r.period} to ${addDays(r.period, 6)}` : r.period,
  }));
  return { rows, totals: { orders: sum(rows, (r) => r.orders), subtotal: sum(rows, (r) => r.subtotal), discount: sum(rows, (r) => r.discount), tax: sum(rows, (r) => r.tax), total: sum(rows, (r) => r.total), paid: sum(rows, (r) => r.paid) } };
}

function products({ from, to }) {
  const items = itemsOf(ordersBetween(from, to));
  const by = new Map();
  for (const i of items) {
    const r = by.get(i.product_id) || { qty: 0, revenue: 0, orders: new Set() };
    r.qty += i.qty; r.revenue += i.line_total; r.orders.add(i.order_id);
    by.set(i.product_id, r);
  }
  const cats = new Map(db.categories.rows.map((c) => [c.id, c.name]));
  const all = db.products.all().map((p) => {
    const r = by.get(p.id);
    return { id: p.id, sku: p.sku, name: p.name, category_name: cats.get(p.category_id) || '', active: p.active, stock_qty: p.stock_qty, min_stock: p.min_stock,
      qty_sold: r ? r.qty : 0, revenue: r ? round2(r.revenue) : 0, orders: r ? r.orders.size : 0 };
  });
  return {
    best_selling: [...all].filter((p) => p.qty_sold > 0).sort((a, b) => b.qty_sold - a.qty_sold).slice(0, 50),
    slow_moving: [...all].filter((p) => p.active).sort((a, b) => a.qty_sold - b.qty_sold || a.name.localeCompare(b.name)).slice(0, 50),
    low_stock: all.filter((p) => p.active && p.stock_qty > 0 && p.stock_qty <= p.min_stock).sort((a, b) => a.stock_qty - b.stock_qty),
    out_of_stock: all.filter((p) => p.active && p.stock_qty <= 0),
  };
}

function users({ from, to }) {
  const orders = ordersBetween(from, to);
  const map = new Map();
  for (const o of orders) {
    const r = map.get(o.user_id) || { user_id: o.user_id, user_name: o.user_name, orders: 0, sales: 0, discount: 0 };
    r.orders += 1; r.sales += o.grand_total; r.discount += o.total_discount;
    map.set(o.user_id, r);
  }
  return { rows: [...map.values()].map((r) => ({ ...r, sales: round2(r.sales), discount: round2(r.discount) })).sort((a, b) => b.sales - a.sales) };
}

function shopkeepers({ from, to }) {
  const orders = ordersBetween(from, to);
  const map = new Map();
  for (const o of orders) {
    const r = map.get(o.shopkeeper_id) || { shopkeeper_id: o.shopkeeper_id, shopkeeper_name: o.shopkeeper_name, shop_name: o.shop_name, orders: 0, purchases: 0, paid: 0, last_order: '' };
    r.orders += 1; r.purchases += o.grand_total; r.paid += o.paid_amount;
    const d = localDate(o.created_at); if (d > r.last_order) r.last_order = d;
    map.set(o.shopkeeper_id, r);
  }
  return { rows: [...map.values()].map((r) => ({ ...r, purchases: round2(r.purchases), paid: round2(r.paid), outstanding: round2(r.purchases - r.paid) })).sort((a, b) => b.purchases - a.purchases) };
}

function ordersByCategory(items) {
  const m = new Map();
  for (const i of items) {
    const k = i.category || 'Uncategorised';
    if (!m.has(k)) m.set(k, new Set());
    m.get(k).add(i.order_id);
  }
  return [...m.entries()].map(([label, set]) => ({ label, value: set.size })).sort((a, b) => b.value - a.value).slice(0, 8);
}

function dashboard() {
  const today = localDate();
  const month = today.slice(0, 7);
  const all = db.orders.all();
  const sales_ = all.filter(isSale);
  const todays = sales_.filter((o) => localDate(o.created_at) === today);
  const monthly = sales_.filter((o) => localMonth(o.created_at) === month);

  const cards = {
    total_products: db.products.count(),
    active_products: db.products.count((p) => p.active),
    total_categories: db.categories.count((c) => !c.parent_id),
    total_shopkeepers: db.shopkeepers.count(),
    total_team_members: db.users.count((u) => u.role !== 'admin'),
    todays_orders: todays.length,
    todays_sales: sum(todays, (o) => o.grand_total),
    monthly_orders: monthly.length,
    monthly_sales: sum(monthly, (o) => o.grand_total),
    pending_orders: all.filter((o) => o.status === 'Pending').length,
    completed_orders: all.filter((o) => o.status === 'Delivered').length,
    low_stock: db.products.count((p) => p.active && p.stock_qty > 0 && p.stock_qty <= p.min_stock),
    out_of_stock: db.products.count((p) => p.active && p.stock_qty <= 0),
  };

  // daily sales - last 30 days (zero-filled)
  const daily = []; const byDay = new Map();
  for (const o of sales_) { const d = localDate(o.created_at); byDay.set(d, (byDay.get(d) || 0) + o.grand_total); }
  for (let i = 29; i >= 0; i--) { const d = addDays(today, -i); daily.push({ label: d.slice(5), total: round2(byDay.get(d) || 0) }); }
  // monthly sales - last 12 months
  const byMonth = new Map();
  for (const o of sales_) { const m = localMonth(o.created_at); byMonth.set(m, (byMonth.get(m) || 0) + o.grand_total); }
  const monthlySeries = []; let [yy, mm] = month.split('-').map(Number);
  for (let i = 0; i < 12; i++) { monthlySeries.unshift({ label: `${yy}-${String(mm).padStart(2, '0')}`, total: round2(byMonth.get(`${yy}-${String(mm).padStart(2, '0')}`) || 0) }); mm--; if (mm === 0) { mm = 12; yy--; } }

  const items = itemsOf(sales_);
  const tally = (keyFn, valFn, limit = 8) => {
    const m = new Map();
    for (const i of items) { const k = keyFn(i); m.set(k, (m.get(k) || 0) + valFn(i)); }
    return [...m.entries()].map(([label, value]) => ({ label: label || 'Uncategorised', value: round2(value) })).sort((a, b) => b.value - a.value).slice(0, limit);
  };
  const byTeam = new Map(); const byShop = new Map();
  for (const o of sales_) {
    byTeam.set(o.user_name, (byTeam.get(o.user_name) || 0) + o.grand_total);
    const sk = o.shop_name || o.shopkeeper_name; byShop.set(sk, (byShop.get(sk) || 0) + o.grand_total);
  }
  const top = (m) => [...m.entries()].map(([label, value]) => ({ label, value: round2(value) })).sort((a, b) => b.value - a.value).slice(0, 8);

  return {
    cards,
    charts: {
      daily_sales: daily,
      monthly_sales: monthlySeries,
      orders_by_category: ordersByCategory(items),
      top_products: tally((i) => i.name, (i) => i.qty),
      sales_by_team_member: top(byTeam),
      sales_by_shopkeeper: top(byShop),
    },
    low_stock_items: inventory.summary().filter((p) => p.status !== 'ok' && p.active).sort((a, b) => a.available - b.available).slice(0, 8),
  };
}

module.exports = { sales, products, users, shopkeepers, dashboard, ordersBetween, isSale };
