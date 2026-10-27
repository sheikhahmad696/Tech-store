const express = require('express');
const db = require('../db');
const audit = require('../services/audit');
const inventory = require('../services/inventory');
const { includesCI, paginate } = require('../util');

const router = express.Router(); // admin only

router.get('/', (req, res) => {
  const q = req.query;
  let rows = inventory.summary();
  if (q.q) rows = rows.filter((r) => includesCI(r.name, q.q) || includesCI(r.sku, q.q) || includesCI(r.brand, q.q));
  if (q.category_id) rows = rows.filter((r) => r.category_id === Number(q.category_id));
  const counts = { all: rows.length, low: rows.filter((r) => r.status === 'low').length, out: rows.filter((r) => r.status === 'out').length };
  if (q.filter === 'low') rows = rows.filter((r) => r.status === 'low');
  else if (q.filter === 'out') rows = rows.filter((r) => r.status === 'out');
  rows.sort((a, b) => a.name.localeCompare(b.name));
  res.json({ ...paginate(rows, q.page, q.pageSize || 50), counts });
});

router.get('/movements', (req, res) => {
  const q = req.query;
  let rows = db.stock_movements.all();
  if (q.product_id) rows = rows.filter((m) => m.product_id === Number(q.product_id));
  if (q.type) rows = rows.filter((m) => m.type === q.type);
  if (q.q) rows = rows.filter((m) => includesCI(m.product_name, q.q) || includesCI(m.sku, q.q) || includesCI(m.reference, q.q));
  rows.sort((a, b) => b.id - a.id);
  res.json(paginate(rows, q.page, q.pageSize || 50));
});

router.post('/adjust', (req, res) => {
  const b = req.body || {};
  const before = db.products.find(b.product_id);
  const p = inventory.adjust(req.user, b);
  audit.log(req.user, `Stock ${b.type === 'IN' ? 'in' : b.type === 'OUT' ? 'out' : 'adjusted'}`, 'product', p.id, `${p.name}${b.note ? ' - ' + b.note : ''}`, before.stock_qty, p.stock_qty);
  res.json({ product: { id: p.id, name: p.name, stock_qty: p.stock_qty } });
});

module.exports = router;
