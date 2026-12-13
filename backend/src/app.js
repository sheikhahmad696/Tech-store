const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const cfg = require('./config');
const db = require('./db');
const { ensureSeed } = require('./seed');
const { authenticate, optionalAuth, requireAdmin } = require('./auth');
const settingsRoutes = require('./routes/settings');
const { serveImage } = require('./image-store');
const { HttpError } = require('./util');

let dbInitPromise = null;

async function ensureDbInit() {
  if (db.isConnected) return;
  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      try {
        await db.init();
        ensureSeed();
        await db.flush();
      } catch (err) {
        dbInitPromise = null;
        throw err;
      }
    })();
  }
  return dbInitPromise;
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

// Configure CORS
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (like mobile apps, curl, or same-origin)
      if (!origin) return callback(null, true);
      return callback(null, true);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));

// Static uploads (products, categories, branding)
app.use('/uploads', express.static(cfg.UPLOAD_DIR, { maxAge: '7d', fallthrough: true }));

// Health check endpoint (can respond immediately)
const healthHandler = (req, res) =>
  res.json({
    ok: true,
    db: db.isConnected ? 'connected' : 'initializing',
    timestamp: new Date().toISOString(),
  });

app.get('/api/health', healthHandler);
app.get('/health', healthHandler);

// Lazy DB initialization middleware for all API routes
const initMiddleware = async (req, res, next) => {
  try {
    await ensureDbInit();
    // Another serverless instance may have saved since this one started;
    // pull in any newer workbooks before this request reads or writes.
    await db.syncFromBlob();
    next();
  } catch (err) {
    console.error('[serverless] Database initialization error:', err.message);
    res.status(500).json({
      error: 'Data storage initialization failed. Please try again — if the problem continues, check the server logs.',
      details: err.message,
    });
  }
};

// Create API Router
const apiRouter = express.Router();
apiRouter.use(initMiddleware);

// Persist every change BEFORE answering. Writes are debounced (~0.3 s) and
// a Vercel serverless instance can freeze the moment the response is sent,
// so a save that only returns "Saved" may never reach disk or Blob — the
// record silently vanishes on the next request. Awaiting the flush here
// guarantees a successful response means the Excel workbooks are written
// locally AND uploaded to Blob. GETs are untouched (nothing to persist).
apiRouter.use((req, res, next) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const origJson = res.json.bind(res);
  const origSend = res.send.bind(res);
  let persisted = false;
  const persist = async () => {
    if (!persisted) {
      persisted = true;
      await db.flush();
    }
  };
  res.json = async (body) => {
    await persist();
    return origJson(body);
  };
  res.send = async (body) => {
    await persist();
    return origSend(body);
  };
  next();
});

apiRouter.use('/branding', settingsRoutes.branding);
apiRouter.use('/auth', require('./routes/auth'));
apiRouter.use('/settings', settingsRoutes.router);
apiRouter.use('/system', settingsRoutes.system);

apiRouter.use('/users', authenticate, requireAdmin, require('./routes/users'));
apiRouter.use('/categories', optionalAuth, require('./routes/categories'));
apiRouter.use('/products', optionalAuth, require('./routes/products'));
apiRouter.use('/inventory', authenticate, requireAdmin, require('./routes/inventory'));
apiRouter.use('/shopkeepers', authenticate, require('./routes/shopkeepers'));
apiRouter.use('/orders', optionalAuth, require('./routes/orders'));
apiRouter.use('/reports', authenticate, requireAdmin, require('./routes/reports'));
apiRouter.use('/export', authenticate, requireAdmin, require('./routes/export'));
apiRouter.use('/audit', authenticate, requireAdmin, require('./routes/audit'));

// Product/category photos stored privately in the Excel Blob store are
// streamed back out here (see image-store.js). Mounted before the API
// router so image loads skip DB init/sync; the handler only ever serves
// the images/ prefix of the store.
app.get('/api/images/:subdir/:filename', serveImage);

// Mount on /api
app.use('/api', apiRouter);

// Also fallback router in case Vercel rewrites stripped /api prefix
app.use((req, res, next) => {
  if (req.url.startsWith('/uploads') || req.url.startsWith('/api')) {
    return next();
  }
  return apiRouter(req, res, next);
});

// 404 for unhandled API calls
app.all(['/api', '/api/*'], (req, res, next) => next(new HttpError(404, 'API endpoint not found')));

// Error handling middleware
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, ...(err.extra || {}) });
  }
  if (err && err.name === 'MulterError') {
    return res.status(400).json({
      error: err.code === 'LIMIT_FILE_SIZE' ? 'Image is too large (max 5 MB)' : err.message,
    });
  }
  console.error('[error]', err);
  res.status(500).json({ error: 'Something went wrong on the server' });
});

module.exports = app;
module.exports.app = app;
module.exports.ensureDbInit = ensureDbInit;
