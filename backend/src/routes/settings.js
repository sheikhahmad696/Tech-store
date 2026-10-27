const fs = require('fs');
const path = require('path');
const express = require('express');
const db = require('../db');
const audit = require('../services/audit');
const settingsSvc = require('../services/settings');
const { requireAdmin, authenticate } = require('../auth');
const { uploader, removeUpload, LOGO } = require('../upload');
const { asyncHandler, bad } = require('../util');
const { UPLOAD_DIR, ASSETS_DIR } = require('../config');

const upload = uploader('branding', { allowed: LOGO });

/** Public: the logo (used on the login page) */
const branding = express.Router();
branding.get('/logo', (req, res) => {
  const s = settingsSvc.getAll();
  const custom = s.logo ? path.join(UPLOAD_DIR, 'branding', path.basename(s.logo)) : '';
  const file = custom && fs.existsSync(custom) ? custom : path.join(ASSETS_DIR, 'logo.png');
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(path.resolve(file));
});

const router = express.Router();

router.get('/public', (req, res) => res.json(settingsSvc.publicInfo()));

router.get('/', authenticate, requireAdmin, (req, res) => res.json({ settings: settingsSvc.forAdmin() }));

router.put('/', authenticate, requireAdmin, (req, res) => {
  const b = { ...(req.body || {}) };
  if (b.tax_percent !== undefined) {
    const t = Number(b.tax_percent);
    if (!Number.isFinite(t) || t < 0 || t > 100) throw bad('Tax percentage must be between 0 and 100');
    b.tax_percent = String(t);
  }
  for (const k of ['invoice_prefix', 'order_prefix']) {
    if (b[k] !== undefined && !/^[A-Za-z0-9]{1,10}$/.test(String(b[k]))) throw bad('Prefixes can contain letters and numbers only (max 10)');
  }
  if (b.order_start !== undefined && !(parseInt(b.order_start, 10) > 0)) throw bad('Order numbers must start from a positive number');
  if (!b.wa_access_token) delete b.wa_access_token; // blank = keep the saved token
  if (b.clear_wa_token) b.wa_access_token = '';
  delete b.logo; // changed only through the logo endpoints
  const before = settingsSvc.getAll();
  settingsSvc.setMany(b);
  const changed = Object.keys(b).filter((k) => k in before && String(before[k]) !== String(b[k]) && k !== 'clear_wa_token');
  audit.log(req.user, 'Settings updated', 'settings', '', changed.map((k) => (settingsSvc.SECRET_KEYS.includes(k) ? `${k} (hidden)` : k)).join(', ') || 'no changes');
  res.json({ settings: settingsSvc.forAdmin() });
});

router.post('/logo', authenticate, requireAdmin, upload.single('logo'), (req, res) => {
  if (!req.file) throw bad('Choose a PNG or JPG logo');
  const old = settingsSvc.getAll().logo;
  settingsSvc.setMany({ logo: req.file.filename });
  removeUpload('branding', old);
  audit.log(req.user, 'Logo changed', 'settings', '', req.file.filename);
  res.json({ settings: settingsSvc.forAdmin() });
});

router.delete('/logo', authenticate, requireAdmin, (req, res) => {
  removeUpload('branding', settingsSvc.getAll().logo);
  settingsSvc.setMany({ logo: '' });
  audit.log(req.user, 'Logo reset to default', 'settings', '');
  res.json({ settings: settingsSvc.forAdmin() });
});

/** Re-read all Excel files (after editing them by hand) */
const system = express.Router();
system.post('/reload', authenticate, requireAdmin, asyncHandler(async (req, res) => {
  await db.reloadAll();
  audit.log(req.user, `Data reloaded from ${db.isConnected ? 'Supabase (PostgreSQL)' : 'Database'}`, 'system', '');
  res.json({ ok: true });
}));

module.exports = { router, branding, system };
