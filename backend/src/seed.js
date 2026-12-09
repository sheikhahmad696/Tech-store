/** First-run setup: default admin and settings. Does nothing for data that already exists. */
const db = require('./db');
const settingsSvc = require('./services/settings');
const { hashPassword } = require('./auth');
const { nowISO } = require('./util');
const cfg = require('./config');

function ensureSeed() {
  const now = nowISO();

  // Ensure default admin user
  const adminUser = db.users.findOne((u) => u.email === cfg.ADMIN_EMAIL || u.username === 'admin');
  if (!adminUser) {
    db.users.insert({
      name: 'Administrator',
      username: 'admin',
      email: cfg.ADMIN_EMAIL,
      password_hash: hashPassword(cfg.ADMIN_PASSWORD),
      role: 'admin',
      permissions: '',
      active: true,
      token_version: 1,
      created_at: now,
      updated_at: now,
    });
    console.log(`[setup] Admin account created: ${cfg.ADMIN_EMAIL} / ${cfg.ADMIN_PASSWORD}  (change this password after signing in)`);
  }

  settingsSvc.ensureDefaults();
}

module.exports = { ensureSeed };
