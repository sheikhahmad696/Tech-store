/** First-run setup: default admin, categories, sample data and settings. Does nothing for data that already exists. */
const db = require('./db');
const seed = require('./seed-data.json');
const settingsSvc = require('./services/settings');
const { nextShopkeeperCode } = require('./services/catalog');
const { hashPassword, DEFAULT_TEAM_PERMS } = require('./auth');
const { computeFinalPrice } = require('./pricing');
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

  // Ensure demo seller / team member exists
  const salesUser = db.users.findOne((u) => u.email === 'sales@techshop.pk' || u.username === 'sales');
  if (!salesUser) {
    db.users.insert({
      name: 'Sales Demo',
      username: 'sales',
      email: 'sales@techshop.pk',
      password_hash: hashPassword('Sales@123'),
      role: 'team',
      permissions: DEFAULT_TEAM_PERMS.join(','),
      active: true,
      token_version: 1,
      created_at: now,
      updated_at: now,
    });
    console.log('[setup] Demo team member created: sales@techshop.pk / Sales@123');
  } else if (!salesUser.active || !salesUser.password_hash) {
    db.users.update(salesUser.id, {
      active: true,
      password_hash: hashPassword('Sales@123'),
      role: 'team',
      permissions: DEFAULT_TEAM_PERMS.join(','),
      updated_at: now,
    });
  }

  if (!db.categories.count() && cfg.SEED_DEMO) {
    for (const name of seed.categories) db.categories.insert({ name, parent_id: 0, active: true, created_at: now, updated_at: now });
    for (const s of seed.subcategories) {
      const parent = db.categories.findOne((c) => !c.parent_id && c.name === s.parent);
      if (parent) db.categories.insert({ name: s.name, parent_id: parent.id, active: true, created_at: now, updated_at: now });
    }
  }

  if (!db.products.count() && cfg.SEED_DEMO) {
    for (const sp of seed.products) {
      const cat = db.categories.findOne((c) => !c.parent_id && c.name === sp.category);
      if (!cat) continue;
      const sub = sp.subcategory ? db.categories.findOne((c) => c.parent_id === cat.id && c.name === sp.subcategory) : null;
      const row = { name: sp.name, sku: sp.sku, category_id: cat.id, subcategory_id: sub ? sub.id : 0, brand: sp.brand, description: sp.description,
        purchase_price: sp.purchase_price, selling_price: sp.selling_price, discount_type: sp.discount_type, discount_value: sp.discount_value,
        quantity_tiers: sp.quantity_tiers, stock_qty: sp.stock_qty, min_stock: sp.min_stock, active: true, created_at: now, updated_at: now };
      row.final_price = computeFinalPrice(row);
      const p = db.products.insert(row);
      db.stock_movements.insert({ created_at: now, product_id: p.id, sku: p.sku, product_name: p.name, type: 'INITIAL', qty: p.stock_qty, balance_after: p.stock_qty, reference: '', note: 'Opening stock', user_name: 'System' });
    }
  }

  if (!db.shopkeepers.count() && cfg.SEED_DEMO) {
    for (const s of seed.shopkeepers) db.shopkeepers.insert({ ...s, code: nextShopkeeperCode(), active: true, created_by: 'System', created_at: now, updated_at: now });
  }

  settingsSvc.ensureDefaults();
}

module.exports = { ensureSeed };
