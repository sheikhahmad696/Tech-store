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

// JWT secret: from env, otherwise generated once and kept next to the data
// files (local development). There is deliberately NO hardcoded fallback
// secret: without JWT_SECRET, sessions cannot survive a restart.
function loadSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  try {
    const f = path.join(DATA_DIR, '.jwt_secret');
    if (fs.existsSync(f)) return fs.readFileSync(f, 'utf8').trim();
    const s = crypto.randomBytes(48).toString('hex');
    fs.writeFileSync(f, s, { mode: 0o600 });
    console.warn('[config] WARNING: JWT_SECRET is not set. A random secret was generated and saved to data/.jwt_secret (local development only). Set JWT_SECRET in production — sessions will not survive restarts without it.');
    return s;
  } catch {
    console.warn('[config] WARNING: JWT_SECRET is not set and no secret could be saved. Using a random in-memory secret — all sessions will be invalidated on restart. Set the JWT_SECRET environment variable.');
    return crypto.randomBytes(48).toString('hex');
  }
}

if (isVercel && !process.env.JWT_SECRET) {
  console.warn('[config] WARNING: JWT_SECRET is not set on Vercel. Sessions will break on every cold start. Set JWT_SECRET in the Vercel dashboard (Settings > Environment Variables).');
}

module.exports = {
  PORT: Number(process.env.PORT) || 5000,
  IS_VERCEL: isVercel,
  DATA_DIR,
  UPLOAD_DIR,
  INVOICE_DIR,
  ASSETS_DIR,
  TZ: process.env.APP_TZ || 'Asia/Karachi',
  JWT_SECRET: loadSecret(),
  JWT_EXPIRES: process.env.JWT_EXPIRES || '12h',
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  PUBLIC_URL: process.env.PUBLIC_URL || 'http://localhost:5173',
  ADMIN_EMAIL: process.env.ADMIN_EMAIL || 'techshop@admin.com',
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || 'Admin@987',
  // Max data rows per Excel sheet before new inserts roll over to a new
  // shard workbook (e.g. orders_2.xlsx). Excel itself caps a sheet at
  // 1,048,576 rows; override with EXCEL_ROLLOVER_ROWS to test with a
  // small limit. See db.js sharding.
  ROLLOVER_ROWS: Number(process.env.EXCEL_ROLLOVER_ROWS) || 1048576,
  // Vercel Blob token (Vercel only): syncs the Excel workbooks so data
  // survives restarts and redeploys, and also stores product/category
  // photos privately under images/ (served via /api/images/… — see
  // image-store.js), so no second store or env var is needed for photos.
  // Empty locally — plain files in backend/data/ are used instead.
  // See VERCEL_DEPLOYMENT.md.
  BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN || '',
  // OPTIONAL token for a SEPARATE *public* Vercel Blob store for images.
  // When set it takes precedence for photos; when empty (the normal case)
  // photos use the private store above. Empty locally — images stay on
  // disk under backend/data/uploads/ instead.
  IMAGES_BLOB_READ_WRITE_TOKEN: process.env.IMAGES_BLOB_READ_WRITE_TOKEN || '',
  SMTP: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'TechShop <no-reply@techshop.pk>',
  },
};
