const express = require('express');
const orders = require('../services/orders');
const whatsapp = require('../services/whatsapp');
const { requirePerm, requireAdmin, hasPerm } = require('../auth');
const { asyncHandler, notFound, forbidden, bad } = require('../util');

const router = express.Router();

const db = require('../db');

function load(req) {
  const o = orders.getFull(req.params.id);
  if (!o) throw notFound('Order not found');
  if (!req.user || !orders.canAccess(req.user, o)) throw forbidden();
  return o;
}

router.get('/meta', (req, res) => res.json({ statuses: orders.STATUSES, payment_statuses: orders.PAYMENT_STATUSES }));

router.get('/', (req, res) => {
  if (!req.user) throw forbidden('Please sign in to view staff orders');
  res.json(orders.list(req.user, req.query));
});

// Buyer Public Checkout (no login needed)
router.post('/public', (req, res) => {
  res.status(201).json({ order: orders.createPublicOrder(req.body || {}) });
});

// Public Order Tracking by Order Number (e.g. TS-10001)
router.get('/track/:order_no', (req, res) => {
  const clean = String(req.params.order_no || '').trim().toUpperCase();
  const order = db.orders.findOne((o) => String(o.order_no).toUpperCase() === clean);
  if (!order) throw notFound('Order not found with number ' + clean);
  const full = orders.getFull(order.id);
  res.json({
    order: {
      id: full.id,
      order_no: full.order_no,
      created_at: full.created_at,
      shopkeeper_name: full.shopkeeper_name,
      shop_name: full.shop_name,
      status: full.status,
      payment_status: full.payment_status,
      subtotal: full.subtotal,
      total_discount: full.total_discount,
      tax_amount: full.tax_amount,
      grand_total: full.grand_total,
      notes: full.notes,
      items: (full.items || []).map((i) => ({ name: i.name, sku: i.sku, qty: i.qty, unit_price: i.unit_price, line_total: i.line_total })),
    }
  });
});

// Public Order Summary for confirmation page
router.get('/:id/public-summary', (req, res) => {
  const full = orders.getFull(req.params.id);
  if (!full) throw notFound('Order not found');
  res.json({
    order: {
      id: full.id,
      order_no: full.order_no,
      created_at: full.created_at,
      shopkeeper_name: full.shopkeeper_name,
      shop_name: full.shop_name,
      status: full.status,
      payment_status: full.payment_status,
      subtotal: full.subtotal,
      total_discount: full.total_discount,
      tax_amount: full.tax_amount,
      grand_total: full.grand_total,
      notes: full.notes,
      items: (full.items || []).map((i) => ({ name: i.name, sku: i.sku, qty: i.qty, unit_price: i.unit_price, line_total: i.line_total })),
    }
  });
});

router.get('/:id', (req, res) => res.json({ order: load(req) }));

router.post('/', requirePerm('create_orders'), (req, res) => {
  res.status(201).json({ order: orders.createOrder(req.user, req.body || {}) });
});

// Admin: edit items / notes / status / payment, cancel
router.put('/:id', requireAdmin, (req, res) => {
  res.json({ order: orders.updateOrder(req.user, req.params.id, req.body || {}) });
});

// Owner (or admin): turn a draft into a real order
router.post('/:id/submit', requirePerm('create_orders'), (req, res) => {
  res.json({ order: orders.submitDraft(req.user, req.params.id) });
});

router.delete('/:id', (req, res) => {
  orders.deleteDraft(req.user, req.params.id);
  res.json({ ok: true });
});

// Generate (or fetch) the invoice record for an order
router.post('/:id/invoice', requirePerm('generate_invoices'), asyncHandler(async (req, res) => {
  load(req);
  const r = await whatsapp.renderInvoice(req.user, req.params.id);
  res.json({ invoice: r.invoice, order: orders.getFull(req.params.id) });
}));

// Download the invoice PDF (always rendered fresh from the current order data)
router.get('/:id/invoice.pdf', requirePerm('generate_invoices'), asyncHandler(async (req, res) => {
  load(req);
  const r = await whatsapp.renderInvoice(req.user, req.params.id);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="${r.invoice.invoice_no}.pdf"`);
  res.send(Buffer.from(r.bytes));
}));

router.post('/:id/whatsapp', requirePerm('send_whatsapp'), asyncHandler(async (req, res) => {
  load(req);
  res.json(await whatsapp.sendInvoice(req.user, req.params.id));
}));

module.exports = router;
