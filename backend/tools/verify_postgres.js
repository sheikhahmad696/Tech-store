/**
 * Verification Tool for Supabase PostgreSQL database
 */
const postgres = require('../src/postgres');
const cfg = require('../src/config');
const schema = require('../src/schema.json');

async function check() {
  console.log('--- SUPABASE (POSTGRESQL) STATUS ---');
  console.log(`Host:     ${cfg.DB_HOST}:${cfg.DB_PORT}`);
  console.log(`User:     ${cfg.DB_USER}`);
  console.log(`Database: ${cfg.DB_NAME}`);
  console.log(`SSL:      ${cfg.DB_SSL}`);
  console.log('-----------------------------------');

  const ok = await postgres.testConnection();
  if (!ok) {
    console.error('❌ Failed to reach Supabase database.');
    process.exit(1);
  }
  console.log('✓ Successfully connected to Supabase PostgreSQL!');

  const pool = postgres.getPool();
  console.log('\nTable status:');
  for (const tableName of Object.keys(schema)) {
    try {
      const res = await pool.query(`SELECT COUNT(*)::int as cnt FROM "${tableName}"`);
      console.log(`  ✓ ${tableName.padEnd(16)}: ${res.rows[0].cnt} rows`);
    } catch (e) {
      console.log(`  ⚠ ${tableName.padEnd(16)}: Not found or error (${e.message})`);
    }
  }

  await pool.end();
}

check().catch((e) => {
  console.error(e);
  process.exit(1);
});
