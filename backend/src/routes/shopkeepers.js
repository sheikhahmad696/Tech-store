const express = require('express');
const db = require('../db');
const audit = require('../services/audit');
const { nextShopkeeperCode } = require('../services/catalog');
const { requireAdmin, hasPerm } = require('../auth');
const { bad, notFound, forbidden, nowISO, includesCI, paginate } = require('../util');

const router = express.Router();
const FIELDS = ['name', 'shop_name', 'mobile', 'whatsapp', 'address', 'city', 'area', 'email', 'tax_info', 'notes'];

function clean(body, existing) {
  const o = {};
  for (const k of FIELDS) o[k] = String(body[k] !== undefined ? body[k] : existing ? existing[k] : '').trim().slice(0, 300);
  if (!o.name && !o.shop_name) throw bad('Enter the shopkeeper name or the shop name');
  if (!o.name) o.name = o.shop_name;
  if (!o.mobile && !o.whatsapp) throw bad('Enter a mobile or WhatsApp number');
  if (!o.whatsapp) o.whatsapp = o.mobile;
  if (!o.mobile) o.mobile = o.whatsapp;
  if (o.email && !/^\S+@\S+\.\S+$/.test(o.email)) throw bad('Enter a valid email address');
  return o;
}

router.get('/', (req, res) => {
  const q = req.query;
  let rows = db.shopkeepers.all();
  if (req.user.role !== 'admin') rows = rows.filter((s) => s.active);
  else if (q.active === 'true') rows = rows.filter((s) => s.active);
  else if (q.active === 'false') rows = rows.filter((s) => !s.active);
  if (q.q) {
    const words = String(q.q).trim().split(/\s+/);
    rows = rows.filter((s) => words.every((w) => [s.name, s.shop_name, s.mobile, s.whatsapp, s.city, s.area, s.code].some((f) => includesCI(f, w))));
  }
  if (q.city) rows = rows.filter((s) => s.city.toLowerCase() === String(q.city).toLowerCase());
  rows.sort((a, b) => (a.shop_name || a.name).localeCompare(b.shop_name || b.name));
  res.json(paginate(rows, q.page, q.pageSize || 50));
});

router.get('/:id', (req, res) => {
  const s = db.shopkeepers.find(req.params.id);
  if (!s || (!s.active && req.user.role !== 'admin')) throw notFound('Shopkeeper not found');
  res.json({ shopkeeper: s });
});

router.post('/', (req, res) => {
  if (!hasPerm(req.user, 'add_shopkeepers')) throw forbidden();
  const now = nowISO();
  const s = db.shopkeepers.insert({ ...clean(req.body || {}), code: nextShopkeeperCode(), active: true, created_by: req.user.name, created_at: now, updated_at: now });
  audit.log(req.user, 'Shopkeeper created', 'shopkeeper', s.id, `${s.shop_name || s.name} (${s.code})`);
  res.status(201).json({ shopkeeper: s });
});

router.put('/:id', (req, res) => {
  if (!hasPerm(req.user, 'edit_shopkeepers')) throw forbidden();
  const old = db.shopkeepers.find(req.params.id);
  if (!old) throw notFound('Shopkeeper not found');
  const patch = clean(req.body || {}, old);
  if (req.user.role === 'admin' && req.body.active !== undefined) patch.active = !!req.body.active;
  const s = db.shopkeepers.update(old.id, { ...patch, updated_at: nowISO() });
  audit.log(req.user, old.active && !s.active ? 'Shopkeeper deactivated' : 'Shopkeeper updated', 'shopkeeper', s.id, `${s.shop_name || s.name} (${s.code})`);
  res.json({ shopkeeper: s });
});

router.delete('/:id', requireAdmin, (req, res) => {
  const s = db.shopkeepers.find(req.params.id);
  if (!s) throw notFound('Shopkeeper not found');
  if (db.orders.count((o) => o.shopkeeper_id === s.id)) throw bad('This shopkeeper has orders. Deactivate them instead of deleting.');
  db.shopkeepers.remove(s.id);
  audit.log(req.user, 'Shopkeeper deleted', 'shopkeeper', s.id, `${s.shop_name || s.name}`);
  res.json({ ok: true });
});

module.exports = router;
