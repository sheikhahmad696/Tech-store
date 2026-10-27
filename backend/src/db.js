/**
 * Database Layer for TechShop.
 *
 * PostgreSQL (Supabase) database engine with zero-latency in-memory caching
 * and automatic write-through persistence.
 */
const schema = require('./schema.json');
const { DB_NAME, DB_HOST, DB_PORT, DB_URL } = require('./config');
const postgres = require('./postgres');

function coerce(raw, type) {
  if (raw === null || raw === undefined) return blankFor(type);
  if (type === 'n') {
    if (raw === '') return 0;
    const n = Number(String(raw).replace(/,/g, ''));
    return Number.isFinite(n) ? n : 0;
  }
  if (type === 'b') {
    if (typeof raw === 'boolean') return raw;
    if (raw === 1 || raw === '1') return true;
    if (raw === 0 || raw === '0') return false;
    return /^(true|yes|y|1|active)$/i.test(String(raw).trim());
  }
  return String(raw);
}

const blankFor = (type) => (type === 'n' ? 0 : type === 'b' ? true : '');

class Table {
  constructor(db, name, def) {
    this.db = db;
    this.name = name;
    this.pk = def.pk;
    this.cols = def.columns;
    this.rows = [];
    this.map = new Map();
    this.seq = 0;
  }

  _key(id) {
    return this.pk === 'id' ? Number(id) : String(id);
  }

  _blank() {
    const r = {};
    for (const [k, t] of this.cols) r[k] = blankFor(t);
    return r;
  }

  _reset(rows) {
    this.rows = rows;
    this.map = new Map(rows.map((r) => [this._key(r[this.pk]), r]));
    this.seq = this.pk === 'id' ? rows.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) : 0;
  }

  all() {
    return this.rows.map((r) => ({ ...r }));
  }

  where(fn) {
    return this.rows.filter(fn).map((r) => ({ ...r }));
  }

  count(fn) {
    return fn ? this.rows.filter(fn).length : this.rows.length;
  }

  find(id) {
    const r = this.map.get(this._key(id));
    return r ? { ...r } : null;
  }

  findOne(fn) {
    const r = this.rows.find(fn);
    return r ? { ...r } : null;
  }

  insert(obj) {
    const row = this._blank();
    for (const [k, type] of this.cols) {
      if (obj[k] !== undefined && obj[k] !== null) {
        row[k] = coerce(obj[k], type);
      }
    }
    if (this.pk === 'id') {
      if (!row.id) row.id = ++this.seq;
      else if (row.id > this.seq) this.seq = row.id;
    }
    this.rows.push(row);
    this.map.set(this._key(row[this.pk]), row);

    this.db.persistInsert(this.name, row);
    return { ...row };
  }

  update(id, patch) {
    const key = this._key(id);
    const row = this.map.get(key);
    if (!row) return null;

    const changes = {};
    for (const [k, type] of this.cols) {
      if (k !== this.pk && patch[k] !== undefined && patch[k] !== null) {
        const val = coerce(patch[k], type);
        row[k] = val;
        changes[k] = val;
      }
    }

    this.db.persistUpdate(this.name, this.pk, key, changes, row);
    return { ...row };
  }

  remove(id) {
    const key = this._key(id);
    if (!this.map.has(key)) return false;
    this.map.delete(key);
    this.rows = this.rows.filter((r) => this._key(r[this.pk]) !== key);

    this.db.persistRemove(this.name, this.pk, key);
    return true;
  }

  removeWhere(fn) {
    const toRemove = this.rows.filter(fn);
    if (!toRemove.length) return 0;
    const removeKeys = toRemove.map((r) => this._key(r[this.pk]));
    const keySet = new Set(removeKeys);
    this.rows = this.rows.filter((r) => !keySet.has(this._key(r[this.pk])));
    for (const k of removeKeys) this.map.delete(k);

    this.db.persistRemoveWhere(this.name, this.pk, removeKeys);
    return removeKeys.length;
  }
}

class DB {
  constructor() {
    this.tables = {};
    this.queue = Promise.resolve();
    this.isConnected = false;

    for (const [name, def] of Object.entries(schema)) {
      this.tables[name] = new Table(this, name, def);
      this[name] = this.tables[name];
    }
  }

  queueOperation(op) {
    this.queue = this.queue
      .then(async () => {
        try {
          await op();
        } catch (err) {
          console.error('[pg] Operation error:', err.message || err);
        }
      })
      .catch((err) => {
        console.error('[pg] Unhandled queue error:', err);
      });
    return this.queue;
  }

  persistInsert(tableName, row) {
    this.queueOperation(async () => {
      const def = schema[tableName];
      const cols = [];
      const placeholders = [];
      const values = [];
      const updateClauses = [];

      let idx = 1;
      for (const [col, type] of def.columns) {
        cols.push(`"${col}"`);
        placeholders.push(`$${idx++}`);
        let val = row[col];
        if (type === 'b') val = !!val;
        else if (type === 'n') val = Number(val) || 0;
        else val = String(val ?? '');
        values.push(val);

        if (col !== def.pk) {
          updateClauses.push(`"${col}" = EXCLUDED."${col}"`);
        }
      }

      let sql = `INSERT INTO "${tableName}" (${cols.join(', ')}) VALUES (${placeholders.join(', ')})`;
      if (updateClauses.length > 0) {
        sql += ` ON CONFLICT ("${def.pk}") DO UPDATE SET ${updateClauses.join(', ')};`;
      } else {
        sql += ` ON CONFLICT ("${def.pk}") DO NOTHING;`;
      }

      const pool = postgres.getPool();
      await pool.query(sql, values);
    });
  }

  persistUpdate(tableName, pk, id, patch, fullRow) {
    this.queueOperation(async () => {
      const def = schema[tableName];
      const setClauses = [];
      const values = [];

      let idx = 1;
      for (const [col, type] of def.columns) {
        if (col === def.pk) continue;
        if (patch[col] !== undefined) {
          setClauses.push(`"${col}" = $${idx++}`);
          let val = patch[col];
          if (type === 'b') val = !!val;
          else if (type === 'n') val = Number(val) || 0;
          else val = String(val ?? '');
          values.push(val);
        }
      }

      if (!setClauses.length) return;
      values.push(id);

      const sql = `UPDATE "${tableName}" SET ${setClauses.join(', ')} WHERE "${pk}" = $${idx};`;
      const pool = postgres.getPool();
      await pool.query(sql, values);
    });
  }

  persistRemove(tableName, pk, id) {
    this.queueOperation(async () => {
      const sql = `DELETE FROM "${tableName}" WHERE "${pk}" = $1;`;
      const pool = postgres.getPool();
      await pool.query(sql, [id]);
    });
  }

  persistRemoveWhere(tableName, pk, ids) {
    if (!ids || !ids.length) return;
    this.queueOperation(async () => {
      const placeholders = ids.map((_, i) => `$${i + 1}`).join(', ');
      const sql = `DELETE FROM "${tableName}" WHERE "${pk}" IN (${placeholders});`;
      const pool = postgres.getPool();
      await pool.query(sql, ids);
    });
  }

  async init() {
    console.log(`[db] Connecting to Supabase (PostgreSQL) database${DB_URL ? ' via DB_URL' : `: ${DB_HOST}:${DB_PORT} / ${DB_NAME}`}`);
    const isReachable = await postgres.testConnection();

    if (!isReachable) {
      const msg = `Could not connect to PostgreSQL. Please verify network connection and credentials.`;
      console.error(`[db] ❌ ${msg}`);
      throw new Error(msg);
    }

    // Ensure all tables exist
    await postgres.initDatabase();

    // Load data from PostgreSQL tables
    const pool = postgres.getPool();
    let totalRows = 0;

    for (const [name, def] of Object.entries(schema)) {
      const t = this.tables[name];
      const res = await pool.query(`SELECT * FROM "${name}" ORDER BY "${def.pk}" ASC;`);
      const coerced = res.rows.map((r) => {
        const row = {};
        for (const [col, type] of def.columns) {
          row[col] = coerce(r[col], type);
        }
        return row;
      });
      t._reset(coerced);
      totalRows += coerced.length;
    }

    this.isConnected = true;
    console.log(`[db] ✓ Connected to Supabase (${DB_NAME})! Loaded ${totalRows} records.`);
  }

  /** Wait until all pending PostgreSQL queries have completed. */
  async flush() {
    await this.queue;
  }

  async reloadAll() {
    await this.flush();
    const pool = postgres.getPool();
    for (const [name, def] of Object.entries(schema)) {
      const res = await pool.query(`SELECT * FROM "${name}" ORDER BY "${def.pk}" ASC;`);
      const coerced = res.rows.map((r) => {
        const row = {};
        for (const [col, type] of def.columns) {
          row[col] = coerce(r[col], type);
        }
        return row;
      });
      this.tables[name]._reset(coerced);
    }
  }
}

module.exports = new DB();
