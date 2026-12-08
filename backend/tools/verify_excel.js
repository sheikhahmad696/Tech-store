/**
 * Print a row-count summary of every Excel workbook.
 * Used by `npm run db:status` in backend/.
 */
const db = require('../src/db');

(async () => {
  await db.init();
  for (const [name, table] of Object.entries(db.tables)) {
    console.log(`${name.padEnd(16)} ${table.count()} rows`);
  }
  await db.flush();
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
