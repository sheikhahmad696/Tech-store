/**
 * Vercel Blob sync for the Excel data workbooks.
 *
 * Vercel's serverless filesystem is read-only except /tmp, and /tmp is
 * ephemeral — workbooks written there would vanish on redeploy or when the
 * instance is recycled. When BLOB_READ_WRITE_TOKEN is set (Vercel only),
 * workbooks are downloaded from Blob on start and uploaded back on every
 * save. Without a token this module is inert and the app uses plain local
 * files (local development).
 *
 * Blob pathnames include a hash of the token itself, so the workbook URLs
 * are not guessable. The files are never linked anywhere, but anyone who
 * learns a blob URL could download it — keep the token secret.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PREFIX_ROOT = 'techshop-data';

function getToken() {
  return process.env.BLOB_READ_WRITE_TOKEN || '';
}

function enabled() {
  return Boolean(getToken());
}

/** Deterministic, unguessable prefix derived from the token itself. */
function prefix() {
  const hash = crypto.createHash('sha256').update(getToken()).digest('hex').slice(0, 32);
  return `${PREFIX_ROOT}/${hash}/`;
}

function pathname(file) {
  return prefix() + file;
}

let sdkWarningShown = false;
function sdk() {
  try {
    return require('@vercel/blob');
  } catch (e) {
    if (!sdkWarningShown) {
      sdkWarningShown = true;
      console.warn('[blob] @vercel/blob is not installed — Blob sync disabled. Run `npm install` in backend/ to enable it.');
    }
    return null;
  }
}

/**
 * List the workbooks currently in Blob.
 * Returns a Map of file name -> blob record ({ url, uploadedAt, size }).
 */
async function listBlobs() {
  const s = sdk();
  if (!s) return new Map();
  const token = getToken();
  const pfx = prefix();
  const { blobs } = await s.list({ prefix: pfx, token });
  const out = new Map();
  for (const b of blobs) out.set(b.pathname.slice(pfx.length), b);
  return out;
}

/**
 * Download one workbook from Blob into `dir` using a record from listBlobs().
 *
 * The store is private, so the download goes through the SDK's authenticated
 * `get()` with `useCache: false` — a plain fetch of the blob URL would be
 * rejected, and a CDN-cached copy could return the pre-upload version.
 */
async function downloadBlob(dir, file, blob) {
  const s = sdk();
  if (!s) throw new Error('@vercel/blob is not installed — cannot download workbooks');
  const res = await s.get(blob.pathname, { access: 'private', token: getToken(), useCache: false });
  if (!res) throw new Error(`Blob not found: ${file}`);
  const chunks = [];
  for await (const chunk of res.stream) chunks.push(chunk);
  fs.writeFileSync(path.join(dir, file), Buffer.concat(chunks));
}

/**
 * Download every workbook present in Blob into `dir`.
 * Returns the list of files downloaded, each with its Blob upload time
 * ({ file, uploadedAt }). Missing files are simply skipped.
 */
async function downloadAll(dir, files) {
  const s = sdk();
  if (!s) return [];
  const blobs = await listBlobs();
  const downloaded = [];
  for (const file of files) {
    const b = blobs.get(file);
    if (!b) continue;
    await downloadBlob(dir, file, b);
    downloaded.push({ file, uploadedAt: new Date(b.uploadedAt).getTime() });
  }
  return downloaded;
}

/** Upload one workbook buffer to Blob, overwriting the previous copy. */
async function upload(file, buffer) {
  const s = sdk();
  if (!s) return false;
  // The store is private: uploading with public access is rejected
  // ("Cannot use public access on a private store"), so every save was
  // silently lost. Private access also keeps the shop's data from being
  // downloadable by anyone who learns a blob URL.
  await s.put(pathname(file), buffer, {
    access: 'private',
    addRandomSuffix: false,
    allowOverwrite: true,
    token: getToken(),
  });
  return true;
}

module.exports = { enabled, pathname, listBlobs, downloadBlob, downloadAll, upload };
