const path = require('path');
const fs = require('fs');
const express = require('express');
const cfg = require('./src/config');
const db = require('./src/db');
const { app, ensureDbInit } = require('./src/app');

async function main() {
  // Eagerly initialize DB and seeds for standalone node execution
  try {
    await ensureDbInit();
  } catch (err) {
    console.error('Warning: Database initialization delayed or failed:', err.message);
  }

  // Local static serving for built React SPA (when running standalone without Vite dev server)
  const dist = path.join(__dirname, '..', 'frontend', 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.get('*', (req, res, next) => {
      if (req.url.startsWith('/api') || req.url.startsWith('/uploads')) {
        return next();
      }
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  const server = app.listen(cfg.PORT, () => {
    console.log(`TechShop API running on http://localhost:${cfg.PORT} (database: Supabase PostgreSQL [${cfg.DB_HOST}])`);
  });

  const shutdown = async () => {
    console.log('Flushing data changes to database...');
    server.close();
    try {
      await db.flush();
    } catch (e) {
      console.error(e);
    }
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  main().catch((e) => {
    console.error('Failed to start server:', e);
    process.exit(1);
  });
}

module.exports = app;
