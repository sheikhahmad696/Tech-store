/**
 * PostgreSQL / Supabase Connection & Pool Management
 */
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME, DB_SSL, DB_URL } = require('./config');

let pool = null;

function getPool() {
  if (!pool) {
    const config = DB_URL
      ? {
          connectionString: DB_URL,
          max: 10,
          idleTimeoutMillis: 30000,
          connectionTimeoutMillis: 10000,
          ssl: DB_SSL ? { rejectUnauthorized: false } : false,
        }
      : {
          host: DB_HOST,
          port: DB_PORT,
          user: DB_USER,
          password: DB_PASSWORD,
          database: DB_NAME,
          max: 10,
          idleTimeoutMillis: 30000,
          connectionTimeoutMillis: 10000,
          ssl: DB_SSL ? { rejectUnauthorized: false } : false,
        };

    pool = new Pool(config);

    pool.on('error', (err) => {
      console.error('[pg] Unexpected client error:', err.message);
    });
  }
  return pool;
}

/** Test if the PostgreSQL / Supabase server is responding */
async function testConnection() {
  const p = getPool();
  try {
    const client = await p.connect();
    await client.query('SELECT 1;');
    client.release();
    return true;
  } catch (err) {
    console.error('[pg] Connection test failed:', err.message);
    return false;
  }
}

/** Ensure all tables exist in Supabase / PostgreSQL */
async function initDatabase() {
  const p = getPool();
  const client = await p.connect();
  try {
    const schemaFile = path.join(__dirname, 'postgres-schema.sql');
    if (fs.existsSync(schemaFile)) {
      const rawSql = fs.readFileSync(schemaFile, 'utf8');
      await client.query(rawSql);
    }
    return true;
  } finally {
    client.release();
  }
}

module.exports = {
  getPool,
  testConnection,
  initDatabase,
};
