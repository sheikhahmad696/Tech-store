const db = require('../db');
const audit = require('./audit');
const settingsSvc = require('./settings');
const inventory = require('./inventory');
const { linePricing } = require('../pricing');
const { bad, notFound, forbidden, round2, num, nowISO, localDate, includesCI, paginate } = require('../util');

const STATUSES = ['Draft', 'Pending', 'Confirmed', 'Processing', 'Dispatched', 'Delivered', 'Cancelled'];
const PAYMENT_STATUSES = ['Unpaid', 'Partial', 'Paid'];
const { affectsStock } = inventory;

// ---------- numbering ----------
function nextOrderNo(st) {
  const prefix = st.order_prefix || 'TS';
  let max = (parseInt(st.order_start, 10) || 10001) - 1;
  for (const o of db.orders.rows) {
    const n = parseInt(String(o.order_no).split('-').pop(), 10);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${prefix}-${max + 1}`;
}

function nextInvoiceNo(st, iso) {
  const prefix = st.invoice_prefix || 'TS';
  const year = localDate(iso).slice(0, 4);
  const stem = `${prefix}-${year}-`;
  let max = 0;
  for (const i of db.invoices.rows) {
    if (i.invoice_no.startsWith(stem)) max = Math.max(max, parseInt(i.invoice_no.slice(stem.length), 10) || 0);
  }
  return `${stem}${String(max + 1).padStart(2, '0')}`;
}

// ---------- helpers ----------
function buildLines(rawItems) {
  const merged = new Map();
  for (const it of rawItems || []) {
    const pid = Number(it.product_id);
    const qty = Math.floor(Number(it.qty));
    if (!pid || !(qty > 0)) throw bad('Every item needs a product and a quantity of at least 1');
    merged.set(pid, (merged.get(pid) || 0) + qty);
  }
  if (!merged.size) throw bad('Add at least one product to the order');
  const cats = new Map(db.categories.rows.map((c) => [c.id, c.name]));
  const lines = [];
  for (const [pid, qty] of merged) {
    const p = db.products.find(pid);
    if (!p) throw bad(`A product in this order (#${pid}) no longer exists`);
    lines.push({ product: p, product_id: p.id, sku: p.sku, name: p.name, category: cats.get(p.category_id) || '', qty, ...linePricing(p, qty) });
  }
  return lines;
}

function totalsOf(lines, taxPercent) {
  const subtotal = round2(lines.reduce((s, l) => s + l.unit_price * l.qty, 0));
  const total_discount = round2(lines.reduce((s, l) => s + l.discount, 0));
  const taxable = subtotal - total_discount;
  const tax_amount = round2((taxable * num(taxPercent)) / 100);
  return { subtotal, total_discount, tax_percent: num(taxPercent), tax_amount, grand_total: round2(taxable + tax_amount) };
}

function insertItems(orderId, lines) {
  for (const l of lines) {
    db.order_items.insert({
      order_id: orderId, product_id: l.product_id, sku: l.sku, name: l.name, category: l.category,
      qty: l.qty, unit_price: l.unit_price, discount: l.discount, line_total: l.line_total,
    });
  }
}

function getFull(id) {
  const order = db.orders.find(id);
  if (!order) return null;
  return {
    ...order,
    items: db.order_items.where((i) => i.order_id === order.id),
    invoice: order.invoice_id ? db.invoices.find(order.invoice_id) : null,
  };
}

const canAccess = (user, order) => user.role === 'admin' || order.user_id === user.id;

function ensureInvoice(order, user) {
  if (order.invoice_id) return db.invoices.find(order.invoice_id);
  const now = nowISO();
  const inv = db.invoices.insert({
    invoice_no: nextInvoiceNo(settingsSvc.getAll(), now),
    order_id: order.id, order_no: order.order_no, created_at: now, whatsapp_status: '',
  });
  db.orders.update(order.id, { invoice_id: inv.id });
  audit.log(user, 'Invoice generated', 'invoice', inv.id, `${inv.invoice_no} for ${order.order_no}`);
  return inv;
}

function derivePayment(paid, grand) {
  if (paid <= 0) return 'Unpaid';
  return paid >= grand ? 'Paid' : 'Partial';
}

// ---------- create ----------
function createOrder(user, body) {
  const status = body.status === 'Draft' ? 'Draft' : 'Pending';
  const sk = db.shopkeepers.find(body.shopkeeper_id);
  if (!sk) throw bad('Please select a shopkeeper');
  if (!sk.active) throw bad('This shopkeeper is inactive');
  const lines = buildLines(body.items);
  for (const l of lines) {
    if (!l.product.active) throw bad(`"${l.name}" is not available any more`);
    if (status !== 'Draft' && l.product.stock_qty < l.qty) {
      throw bad(`Only ${l.product.stock_qty} in stock for "${l.name}" (you asked for ${l.qty})`);
    }
  }
  const st = settingsSvc.getAll();
  const now = nowISO();
  const order = db.orders.insert({
    order_no: nextOrderNo(st), created_at: now, updated_at: now,
    user_id: user.id, user_name: user.name,
    shopkeeper_id: sk.id, shopkeeper_name: sk.name, shop_name: sk.shop_name,
    ...totalsOf(lines, st.tax_percent),
    status, payment_status: 'Unpaid', paid_amount: 0, notes: String(body.notes || '').slice(0, 1000),
  });
  insertItems(order.id, lines);
  if (status !== 'Draft') {
    for (const l of lines) inventory.applyStock(l.product_id, -l.qty, { type: 'ORDER', reference: order.order_no, user });
    ensureInvoice(order, user);
  }
  audit.log(user, status === 'Draft' ? 'Order saved as draft' : 'Order created', 'order', order.id,
    `${order.order_no} for ${sk.shop_name || sk.name} - Rs. ${order.grand_total}`, '', { items: lines.length, total: order.grand_total });
  return getFull(order.id);
}

// ---------- public storefront checkout for buyers (no login needed) ----------
function createPublicOrder(body) {
  const name = String(body.customer_name || '').trim();
  const phone = String(body.customer_phone || '').trim();
  const address = String(body.shipping_address || '').trim();
  const city = String(body.city || '').trim();
  const notes = String(body.notes || '').trim();
  const paymentMethod = String(body.payment_method || 'Cash on Delivery').trim();

  if (!name) throw bad('Please enter your full name');
  if (!phone) throw bad('Please enter your phone number / WhatsApp');
  if (!address) throw bad('Please enter your delivery address');
  if (!city) throw bad('Please enter your city');

  const lines = buildLines(body.items);
  for (const l of lines) {
    if (!l.product.active) throw bad(`"${l.name}" is no longer available`);
    if (l.product.stock_qty < l.qty) {
      throw bad(`Only ${l.product.stock_qty} available in stock for "${l.name}" (requested ${l.qty})`);
    }
  }

  const st = settingsSvc.getAll();
  const now = nowISO();

  // Find or create a record in shopkeepers table for this customer
  let sk = db.shopkeepers.findOne((s) => s.mobile === phone || (s.email && body.customer_email && s.email.toLowerCase() === body.customer_email.toLowerCase()));
  if (!sk) {
    sk = db.shopkeepers.insert({
      code: `ONLINE-${Date.now().toString().slice(-4)}`,
      name,
      shop_name: city ? `${city} Direct Buyer` : 'Online Store Buyer',
      mobile: phone,
      whatsapp: phone,
      address,
      city,
      area: '',
      email: body.customer_email || '',
      tax_info: '',
      notes: `Storefront Buyer. Preferred payment: ${paymentMethod}`,
      active: true,
      created_by: 'Storefront',
      created_at: now,
      updated_at: now,
    });
  }

  const customerUser = { id: 0, name: name || 'Storefront Buyer' };
  const fullNotes = `Deliver to: ${address}, ${city} | Phone: ${phone} | Method: ${paymentMethod}${notes ? ' | Note: ' + notes : ''}`;

  const order = db.orders.insert({
    order_no: nextOrderNo(st),
    created_at: now,
    updated_at: now,
    user_id: 0,
    user_name: 'Storefront Buyer',
    shopkeeper_id: sk.id,
    shopkeeper_name: name,
    shop_name: city ? `${city} (Online)` : 'Online Order',
    ...totalsOf(lines, st.tax_percent),
    status: 'Pending',
    payment_status: 'Unpaid',
    paid_amount: 0,
    notes: fullNotes.slice(0, 1000),
  });

  insertItems(order.id, lines);
  for (const l of lines) {
    inventory.applyStock(l.product_id, -l.qty, { type: 'ORDER', reference: order.order_no, user: customerUser });
  }
  ensureInvoice(order, customerUser);

  audit.log(customerUser, 'Public order placed', 'order', order.id,
    `${order.order_no} placed by ${name} (${city}) - Rs. ${order.grand_total}`, '', { items: lines.length, total: order.grand_total });

  return getFull(order.id);
}

// ---------- update (admin; also used internally for draft submission) ----------
function updateOrder(user, id, body) {
  const old = db.orders.find(id);
  if (!old) throw notFound('Order not found');
  const oldItems = db.order_items.where((i) => i.order_id === old.id);
  const newStatus = body.status !== undefined ? body.status : old.status;
  if (!STATUSES.includes(newStatus)) throw bad('Unknown order status');
  if (body.payment_status !== undefined && !PAYMENT_STATUSES.includes(body.payment_status)) throw bad('Unknown payment status');

  let lines = null;
  if (body.items) {
    if (old.status === 'Cancelled' && newStatus === 'Cancelled') throw bad('A cancelled order cannot be edited. Change its status first.');
    lines = buildLines(body.items);
    for (const l of lines) {
      if (!l.product.active && !oldItems.some((i) => i.product_id === l.product_id)) throw bad(`"${l.name}" is not available any more`);
    }
  }
  let sk = null;
  if (body.shopkeeper_id !== undefined && Number(body.shopkeeper_id) !== old.shopkeeper_id) {
    sk = db.shopkeepers.find(body.shopkeeper_id);
    if (!sk) throw bad('Shopkeeper not found');
  }

  // --- work out stock changes (positive = stock goes back, negative = stock is taken)
  const oldAff = affectsStock(old.status);
  const newAff = affectsStock(newStatus);
  const finalItems = lines || oldItems;
  const delta = new Map();
  if (oldAff) for (const i of oldItems) delta.set(i.product_id, (delta.get(i.product_id) || 0) + i.qty);
  if (newAff) for (const i of finalItems) delta.set(i.product_id, (delta.get(i.product_id) || 0) - i.qty);
  for (const [pid, d] of delta) {
    if (d >= 0) continue;
    const p = db.products.find(pid);
    if (!p || p.stock_qty + d < 0) throw bad(`Not enough stock for "${p ? p.name : '#' + pid}" (available ${p ? p.stock_qty : 0})`);
  }

  // --- apply
  const tax = old.tax_percent;
  const totals = lines ? totalsOf(lines, tax) : null;
  const grand = totals ? totals.grand_total : old.grand_total;
  if (lines) {
    db.order_items.removeWhere((i) => i.order_id === old.id);
    insertItems(old.id, lines);
  }
  const type = !oldAff && newAff ? 'ORDER' : oldAff && !newAff ? 'CANCEL' : 'ORDER_EDIT';
  for (const [pid, d] of delta) {
    if (d !== 0 && db.products.find(pid)) inventory.applyStock(pid, d, { type, reference: old.order_no, user });
  }

  let paid = old.paid_amount;
  if (body.paid_amount !== undefined) paid = round2(Math.min(Math.max(num(body.paid_amount), 0), grand));
  else if (body.payment_status === 'Paid') paid = grand;
  else if (body.payment_status === 'Unpaid') paid = 0;
  else paid = Math.min(paid, grand);
  const payment_status = derivePayment(paid, grand);

  const patch = {
    status: newStatus, payment_status, paid_amount: paid, updated_at: nowISO(),
    notes: body.notes !== undefined ? String(body.notes).slice(0, 1000) : old.notes,
    ...(totals || {}),
    ...(sk ? { shopkeeper_id: sk.id, shopkeeper_name: sk.name, shop_name: sk.shop_name } : {}),
  };
  const updated = db.orders.update(old.id, patch);
  if (newAff && !updated.invoice_id) ensureInvoice(updated, user);

  if (newStatus !== old.status) {
    audit.log(user, newStatus === 'Cancelled' ? 'Order cancelled' : 'Order status changed', 'order', old.id,
      `${old.order_no}: ${old.status} -> ${newStatus}`, old.status, newStatus);
  }
  if (lines) audit.log(user, 'Order edited', 'order', old.id, `${old.order_no} items updated`, { total: old.grand_total }, { total: grand });
  if (payment_status !== old.payment_status || paid !== old.paid_amount) {
    audit.log(user, 'Order payment updated', 'order', old.id, `${old.order_no}: ${payment_status}`, { paid: old.paid_amount }, { paid });
  }
  return getFull(old.id);
}

function submitDraft(user, id) {
  const o = db.orders.find(id);
  if (!o) throw notFound('Order not found');
  if (!canAccess(user, o)) throw forbidden();
  if (o.status !== 'Draft') throw bad('Only draft orders can be submitted');
  return updateOrder(user, id, { status: 'Pending' });
}

function deleteDraft(user, id) {
  const o = db.orders.find(id);
  if (!o) throw notFound('Order not found');
  if (!canAccess(user, o)) throw forbidden();
  if (o.status !== 'Draft') throw bad('Only draft orders can be deleted. Cancel the order instead.');
  db.order_items.removeWhere((i) => i.order_id === o.id);
  db.orders.remove(o.id);
  audit.log(user, 'Draft order deleted', 'order', o.id, o.order_no);
}

// ---------- list ----------
function list(user, q) {
  let rows = db.orders.all();
  if (user.role !== 'admin') rows = rows.filter((o) => o.user_id === user.id);
  else if (q.user_id) rows = rows.filter((o) => o.user_id === Number(q.user_id));
  if (q.status) rows = rows.filter((o) => o.status === q.status);
  if (q.payment_status) rows = rows.filter((o) => o.payment_status === q.payment_status);
  if (q.shopkeeper_id) rows = rows.filter((o) => o.shopkeeper_id === Number(q.shopkeeper_id));
  if (q.from) rows = rows.filter((o) => localDate(o.created_at) >= q.from);
  if (q.to) rows = rows.filter((o) => localDate(o.created_at) <= q.to);
  if (q.q) {
    rows = rows.filter((o) => includesCI(o.order_no, q.q) || includesCI(o.shopkeeper_name, q.q) || includesCI(o.shop_name, q.q) || includesCI(o.user_name, q.q));
  }
  rows.sort((a, b) => b.id - a.id);
  const page = paginate(rows, q.page, q.pageSize);
  const counts = new Map();
  const ids = new Set(page.items.map((o) => o.id));
  for (const it of db.order_items.rows) {
    if (ids.has(it.order_id)) {
      const c = counts.get(it.order_id) || { lines: 0, qty: 0 };
      c.lines += 1; c.qty += it.qty; counts.set(it.order_id, c);
    }
  }
  page.items = page.items.map((o) => ({ ...o, item_lines: (counts.get(o.id) || {}).lines || 0, item_qty: (counts.get(o.id) || {}).qty || 0 }));
  return page;
}

module.exports = {
  STATUSES, PAYMENT_STATUSES, createOrder, createPublicOrder, updateOrder, submitDraft, deleteDraft,
  getFull, canAccess, ensureInvoice, list,
};
