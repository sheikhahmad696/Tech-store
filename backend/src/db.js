/**
 * Database Layer for TechShop.
 *
 * Excel-file storage engine: all data lives in .xlsx workbooks under
 * DATA_DIR (one file per schema "file", one sheet per table, header row =
 * column names — see schema.json). Reads are served from an in-memory
 * cache; every insert/update/remove updates the cache immediately and
 * schedules a debounced (~0.3 s) atomic write of the whole workbook
 * (temp file + rename, retried if the file is locked, e.g. open in
 * Excel). On Vercel the workbooks are additionally synced to Vercel Blob
 * — see ./blob-store.js — because the serverless filesystem is ephemeral.
 */
const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
const schema = require('./schema.json');
const cfg = require('./config');
const blobStore = require('./blob-store');

const WRITE_DEBOUNCE_MS = 300;
const WRITE_RETRY_MS = 5000;
const WRITE_MAX_RETRIES = 12;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

/** Normalise an ExcelJS cell value to a plain JS value. */
function cellValue(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'object') {
    if (typeof v.text === 'string') return v.text; // rich text
    if (v.result !== undefined) return cellValue(v.result); // formula result
    return null;
  }
  return v;
}

/** Value written to a cell for a column of the given type. */
function excelValue(val, type) {
  if (type === 'n') return Number(val) || 0;
  if (type === 'b') return Boolean(val);
  return String(val ?? '');
}

/** Unique workbook files in schema order, each with its [tableName, def] pairs. */
const FILES = (() => {
  const map = new Map();
  for (const [name, def] of Object.entries(schema)) {
    if (!map.has(def.file)) map.set(def.file, []);
    map.get(def.file).push([name, def]);
  }
  return [...map.entries()];
})();
const FILE_NAMES = FILES.map(([f]) => f);
function tablesOf(file) {
  return FILES.find(([f]) => f === file)[1];
}

/** Read one sheet into coerced row objects. Columns are matched by header
 *  name, so a hand-edited file with reordered columns still loads. */
function readSheet(ws, def) {
  const headerRow = ws.getRow(1);
  const colIndex = new Map();
  headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
    const h = String(cellValue(cell.value) ?? '').trim();
    if (h) colIndex.set(h, colNumber);
  });
  const rows = [];
  ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
    if (rowNumber === 1) return; // header
    const out = {};
    let hasValue = false;
    for (const [col, type] of def.columns) {
      const idx = colIndex.get(col);
      const raw = idx ? cellValue(row.getCell(idx).value) : null;
      if (raw !== null && raw !== undefined && raw !== '') hasValue = true;
      out[col] = coerce(raw, type);
    }
    if (hasValue) rows.push(out);
  });
  return rows;
}

class Table {
  constructor(db, name, def) {
    this.db = db;
    this.name = name;
    this.file = def.file;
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

    this.db.markDirty(this.file);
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

    this.db.markDirty(this.file);
    return { ...row };
  }

  remove(id) {
    const key = this._key(id);
    if (!this.map.has(key)) return false;
    this.map.delete(key);
    this.rows = this.rows.filter((r) => this._key(r[this.pk]) !== key);

    this.db.markDirty(this.file);
    return true;
  }

  removeWhere(fn) {
    const toRemove = this.rows.filter(fn);
    if (!toRemove.length) return 0;
    const removeKeys = toRemove.map((r) => this._key(r[this.pk]));
    const keySet = new Set(removeKeys);
    this.rows = this.rows.filter((r) => !keySet.has(this._key(r[this.pk])));
    for (const k of removeKeys) this.map.delete(k);

    this.db.markDirty(this.file);
    return removeKeys.length;
  }
}

class DB {
  constructor() {
    this.tables = {};
    this.isConnected = false;
    this.dirty = new Set();
    this.timers = new Map();
    this.chains = new Map();
    this.blobEnabled = false;
    // Blob upload time (ms) of the version our cache currently reflects,
    // per workbook. Used by syncFromBlob() to spot newer copies uploaded
    // by another serverless instance. Empty when Blob sync is off.
    this.blobVersions = new Map();

    for (const [name, def] of Object.entries(schema)) {
      this.tables[name] = new Table(this, name, def);
      this[name] = this.tables[name];
    }
  }

  /** Mark a workbook dirty: it is written ~0.3 s after the last change. */
  markDirty(file) {
    if (!this.isConnected) return; // init() writes new workbooks itself
    this.dirty.add(file);
    if (this.timers.has(file)) clearTimeout(this.timers.get(file));
    this.timers.set(
      file,
      setTimeout(() => {
        this.timers.delete(file);
        this._enqueueWrite(file);
      }, WRITE_DEBOUNCE_MS)
    );
  }

  /** Serialize writes per file so two saves of the same workbook never overlap. */
  _enqueueWrite(file) {
    const prev = this.chains.get(file) || Promise.resolve();
    const next = prev
      .then(() => this._writeFile(file))
      .catch((err) => console.error(`[db] Write failed for ${file}:`, err.message || err));
    this.chains.set(file, next);
    return next;
  }

  /** Build the workbook buffer for one file from the current cache. */
  async _buildWorkbook(file) {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'TechShop';
    for (const [name, def] of tablesOf(file)) {
      const ws = wb.addWorksheet(def.sheet);
      const header = ws.addRow(def.columns.map(([c]) => c));
      header.font = { bold: true };
      for (const row of this.tables[name].rows) {
        ws.addRow(def.columns.map(([c, t]) => excelValue(row[c], t)));
      }
    }
    return wb.xlsx.writeBuffer();
  }

  /**
   * Atomic local write (temp file + rename, retried while the file is
   * locked) followed by a Blob upload when Blob sync is on.
   * Returns true on success; on persistent failure the file stays dirty
   * so the next change (or flush) retries it.
   */
  async _writeFile(file, attempt = 0) {
    const buffer = Buffer.from(await this._buildWorkbook(file));
    const finalPath = path.join(cfg.DATA_DIR, file);
    const tmpPath = path.join(cfg.DATA_DIR, `.${file}.tmp`);
    try {
      fs.mkdirSync(cfg.DATA_DIR, { recursive: true });
      fs.writeFileSync(tmpPath, buffer);
      fs.renameSync(tmpPath, finalPath);
    } catch (err) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        /* already gone */
      }
      if (attempt < WRITE_MAX_RETRIES) {
        console.warn(
          `[db] Could not write ${file} (${err.code || err.message}) — retrying in ${WRITE_RETRY_MS / 1000}s. Close the file in Excel if it is open.`
        );
        await sleep(WRITE_RETRY_MS);
        return this._writeFile(file, attempt + 1);
      }
      console.error(`[db] Giving up writing ${file} after ${WRITE_MAX_RETRIES} retries:`, err.message || err);
      this.dirty.add(file);
      return false;
    }
    this.dirty.delete(file);
    if (this.blobEnabled) {
      try {
        await blobStore.upload(file, buffer);
        this.blobVersions.set(file, Date.now());
      } catch (err) {
        console.error(`[db] Blob upload failed for ${file}:`, err.message || err);
        this.dirty.add(file);
        return false;
      }
    }
    return true;
  }

  /** Read one workbook from disk into the cache. Returns { exists, rows }. */
  async _readFile(file) {
    const filePath = path.join(cfg.DATA_DIR, file);
    if (!fs.existsSync(filePath)) return { exists: false, rows: 0 };
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.readFile(filePath);
    let total = 0;
    for (const [name, def] of tablesOf(file)) {
      const ws = wb.getWorksheet(def.sheet);
      const rows = ws ? readSheet(ws, def) : [];
      this.tables[name]._reset(rows);
      total += rows.length;
    }
    return { exists: true, rows: total };
  }

  /** Load one workbook; creates it (headers only) when it does not exist yet. */
  async _loadFile(file) {
    const { exists, rows } = await this._readFile(file);
    if (!exists) await this._writeFile(file);
    return rows;
  }

  async init() {
    fs.mkdirSync(cfg.DATA_DIR, { recursive: true });

    this.blobEnabled = blobStore.enabled();
    if (this.blobEnabled) {
      try {
        const downloaded = await blobStore.downloadAll(cfg.DATA_DIR, FILE_NAMES);
        for (const { file, uploadedAt } of downloaded) this.blobVersions.set(file, uploadedAt);
        console.log(`[db] Vercel Blob sync on — downloaded ${downloaded.length} workbook(s)`);
      } catch (err) {
        console.error('[db] Blob download failed — continuing with local files only:', err.message || err);
        this.blobEnabled = false;
      }
    } else if (cfg.IS_VERCEL) {
      console.warn(
        '[db] WARNING: BLOB_READ_WRITE_TOKEN is not set. Excel files are stored in /tmp and WILL BE LOST on redeploy or instance restart. Create a Vercel Blob store and set BLOB_READ_WRITE_TOKEN to persist data.'
      );
    }

    let totalRows = 0;
    for (const [file] of FILES) totalRows += await this._loadFile(file);

    this.isConnected = true;
    console.log(
      `[db] ✓ Excel storage ready — ${FILES.length} workbooks, ${totalRows} records in ${cfg.DATA_DIR}${this.blobEnabled ? ' (synced with Vercel Blob)' : ''}.`
    );
  }

  /** Wait until all pending workbook writes (local + Blob) have completed. */
  async flush() {
    for (const t of this.timers.values()) clearTimeout(t);
    this.timers.clear();
    const pending = [];
    for (const file of [...this.dirty]) pending.push(this._enqueueWrite(file));
    await Promise.all(pending);
    // Also await any writes that were already in flight when flush was called.
    await Promise.all([...this.chains.values()]);
  }

  /**
   * Re-download any workbook that changed in Blob since we last synced.
   *
   * Vercel runs many serverless instances of this app, each with its own
   * in-memory cache. Without this, an instance that has been warm for a
   * while keeps serving stale data after another instance saved a change
   * (e.g. a product save failing with "Please choose a category" because
   * this instance's cache does not have the just-created category).
   * One cheap Blob list call per request; only changed workbooks are
   * downloaded. Files with unflushed local changes are skipped — the
   * in-memory copy is newer than Blob. Never throws: on any failure the
   * request continues with the cached data and the error is logged.
   */
  async syncFromBlob() {
    if (!this.blobEnabled) return;
    let blobs;
    try {
      blobs = await blobStore.listBlobs();
    } catch (err) {
      console.error('[db] Blob sync check failed — continuing with cached data:', err.message || err);
      return;
    }
    for (const [file] of FILES) {
      if (this.dirty.has(file)) continue;
      const b = blobs.get(file);
      if (!b) continue;
      const known = this.blobVersions.get(file) || 0;
      const uploadedAt = new Date(b.uploadedAt).getTime();
      if (uploadedAt > known) {
        try {
          await blobStore.downloadBlob(cfg.DATA_DIR, file, b);
          await this._readFile(file);
          this.blobVersions.set(file, uploadedAt);
        } catch (err) {
          console.error(`[db] Blob re-download failed for ${file} — continuing with cached data:`, err.message || err);
        }
      }
    }
  }

  /** Re-read every workbook from disk into the cache (after hand-editing the files). */
  async reloadAll() {
    await this.flush();
    if (this.blobEnabled) {
      try {
        const downloaded = await blobStore.downloadAll(cfg.DATA_DIR, FILE_NAMES);
        for (const { file, uploadedAt } of downloaded) this.blobVersions.set(file, uploadedAt);
      } catch (err) {
        console.error('[db] Blob re-download failed during reload:', err.message || err);
      }
    }
    for (const [file] of FILES) await this._readFile(file);
  }
}

module.exports = new DB();
