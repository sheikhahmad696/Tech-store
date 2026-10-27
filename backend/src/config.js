const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const isVercel = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : isVercel
  ? path.join('/tmp', 'data')
  : path.join(__dirname, '..', 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const INVOICE_DIR = path.join(DATA_DIR, 'invoices');
const ASSETS_DIR = path.join(__dirname, '..', 'assets');

try {
  for (const d of [DATA_DIR, UPLOAD_DIR, INVOICE_DIR, path.join(UPLOAD_DIR, 'products'), path.join(UPLOAD_DIR, 'categories'), path.join(UPLOAD_DIR, 'branding')]) {
    fs.mkdirSync(d, { recursive: true });
  }
} catch (e) {
  // Gracefully ignored on read-only environments
}

// JWT secret: from env, otherwise generated once and kept next to the data files.
function loadSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  try {
    const f = path.join(DATA_DIR, '.jwt_secret');
    if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim();
    const s = crypto.randomBytes(48).toString('hex');
    fs.writeFileSync(f, s, { mode: 0o600 });
    return s;
  } catch {
    return 'techshop_jwt_default_secret_vercel_2026';
  }
}

module.exports = {
  PORT: Number(process.env.PORT) || 5000,
  DATA_DIR,
  UPLOAD_DIR,
  INVOICE_DIR,
  ASSETS_DIR,
  TZ: process.env.APP_TZ || 'Asia/Karachi',
  JWT_SECRET: loadSecret(),
  JWT_EXPIRES: process.env.JWT_EXPIRES || '12h',
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  PUBLIC_URL: process.env.PUBLIC_URL || 'http://localhost:5173',
  ADMIN_EMAIL: process.env.ADMIN_EMAIL || 'admin@techshop.pk',
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || 'Admin@123',
  SEED_DEMO: String(process.env.SEED_DEMO || 'false') === 'true',
  DB_DRIVER: process.env.DB_DRIVER || 'postgres',
  DB_URL: process.env.DATABASE_URL || process.env.POSTGRES_URL || '',
  DB_HOST: process.env.DB_HOST || 'db.bbwrxujampaqpxggeplr.supabase.co',
  DB_PORT: Number(process.env.DB_PORT) || 5432,
  DB_USER: process.env.DB_USER || 'postgres',
  DB_PASSWORD: process.env.DB_PASSWORD || '',
  DB_NAME: process.env.DB_NAME || 'postgres',
  DB_SSL: String(process.env.DB_SSL ?? 'true') === 'true',
  SMTP: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'TechShop <no-reply@techshop.pk>',
  },
};
