/**
 * Image uploads (product / category photos).
 *
 * Images used to live only on disk under UPLOAD_DIR, served by
 * express.static at /uploads. On Vercel the only writable disk is /tmp,
 * which is per-instance and ephemeral — an image uploaded to one
 * serverless instance 404s when another instance answers the next request
 * (the "3 of 4 images show, then some vanish" bug).
 *
 * Storage, in order of preference:
 *  1. IMAGES_BLOB_READ_WRITE_TOKEN (a separate *public* Blob store):
 *     uploaded with public access, the public Blob URL is stored.
 *  2. BLOB_READ_WRITE_TOKEN — the SAME private Blob store that already
 *     holds the Excel workbooks and is already connected on Vercel, so
 *     no second store and no extra env var are needed. The photo is
 *     uploaded with private access under images/<subdir>/<filename>,
 *     the value stored in Excel is the app URL
 *     /api/images/<subdir>/<filename>, and serveImage() below streams
 *     the private blob back out. The route only ever serves the
 *     images/ prefix, so the Excel workbooks in the same store stay
 *     unreachable through it.
 *  3. Neither token (local development): the old local-disk behaviour —
 *     the file stays under UPLOAD_DIR and the stored value is the bare
 *     filename, served from /uploads (and by serveImage's disk fallback).
 *
 * Records therefore hold a mix of full https Blob URLs, /api/images/…
 * URLs (new / Vercel) and bare filenames (legacy / local); the
 * serializers in services/catalog.js render all three via imageUrl().
 */
const fs = require('fs');
const path = require('path');
const { Readable } = require('stream');
const { removeUpload } = require('./upload');
const cfg = require('./config');

const PREFIX = 'images';
const SUBDIRS = ['products', 'categories', 'branding'];
const FILENAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(jpg|jpeg|png|webp|gif)$/i;

function publicToken() {
  return process.env.IMAGES_BLOB_READ_WRITE_TOKEN || '';
}

function privateToken() {
  return process.env.BLOB_READ_WRITE_TOKEN || '';
}

function enabled() {
  return Boolean(publicToken() || privateToken());
}

let sdkWarningShown = false;
function sdk() {
  try {
    return require('@vercel/blob');
  } catch (e) {
    if (!sdkWarningShown) {
      sdkWarningShown = true;
      console.warn('[images] @vercel/blob is not installed — image uploads stay on local disk. Run `npm install` in backend/ to enable Blob image storage.');
    }
    return null;
  }
}

let vercelWarningShown = false;

function isBlobUrl(value) {
  return typeof value === 'string' && (value.startsWith('http://') || value.startsWith('https://'));
}

function isApiImageUrl(value) {
  return typeof value === 'string' && value.startsWith('/api/images/');
}

/** Public URL for a stored image value: Blob and /api/images URLs as-is, legacy filenames via /uploads. */
function imageUrl(subdir, value) {
  if (!value) return '';
  return isBlobUrl(value) || isApiImageUrl(value) ? value : `/uploads/${subdir}/${value}`;
}

/**
 * Store one multer file (already written to disk by multer) and return the
 * value to persist in the record (and in Excel): the public Blob URL, the
 * /api/images/… URL, or the bare filename in local development.
 *
 * A Blob failure throws — the request must fail loudly instead of saving a
 * record that points at an image that was never stored.
 */
async function storeImage(subdir, file) {
  const s = sdk();
  if (!enabled() || !s) {
    if (!vercelWarningShown && process.env.VERCEL) {
      vercelWarningShown = true;
      console.warn('[images] WARNING: no Blob token is set — images are saved to /tmp only and will NOT persist on Vercel. Connect a Vercel Blob store so BLOB_READ_WRITE_TOKEN is set.');
    }
    return file.filename;
  }
  const buffer = fs.readFileSync(file.path);
  const pathname = `${PREFIX}/${subdir}/${file.filename}`;
  let stored;
  if (publicToken()) {
    const blob = await s.put(pathname, buffer, {
      access: 'public',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: file.mimetype,
      token: publicToken(),
    });
    stored = blob.url;
  } else {
    await s.put(pathname, buffer, {
      access: 'private',
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: file.mimetype,
      token: privateToken(),
    });
    stored = `/api/images/${subdir}/${file.filename}`;
  }
  try { fs.unlinkSync(file.path); } catch { /* temp file already gone */ }
  return stored;
}

/**
 * Delete a stored image value: public Blob URLs and /api/images/… values
 * are deleted from their Blob store, bare filenames from local disk.
 * Best-effort — never throws, so a failed Blob delete cannot fail the
 * request that already removed the image from the record.
 */
async function deleteImage(subdir, value) {
  if (!value) return;
  const s = sdk();
  if (isBlobUrl(value)) {
    if (!s || !publicToken()) return;
    try {
      await s.del(value, { token: publicToken() });
    } catch (e) {
      console.warn(`[images] Blob delete failed for ${value}: ${e.message}`);
    }
    return;
  }
  if (isApiImageUrl(value)) {
    if (!s || !privateToken()) return;
    const pathname = `${PREFIX}/${value.slice('/api/images/'.length)}`;
    try {
      await s.del(pathname, { token: privateToken() });
    } catch (e) {
      console.warn(`[images] Blob delete failed for ${value}: ${e.message}`);
    }
    return;
  }
  removeUpload(subdir, value);
}

/**
 * GET /api/images/:subdir/:filename — stream a privately stored photo.
 * Public on purpose, like the old /uploads static route and the public
 * Blob URLs: product photos are shopfront content, filenames carry a
 * random suffix, and <img> tags cannot send an auth header. Only the
 * images/<subdir>/ prefix of the private store is reachable here —
 * subdir and filename are strictly validated, so the Excel workbooks
 * sharing the store cannot be read through this route.
 */
async function serveImage(req, res) {
  const { subdir, filename } = req.params;
  if (!SUBDIRS.includes(subdir) || !FILENAME_RE.test(filename) || filename.includes('..')) {
    return res.status(404).json({ error: 'Image not found' });
  }
  const s = sdk();
  if (s && privateToken()) {
    try {
      const result = await s.get(`${PREFIX}/${subdir}/${filename}`, {
        access: 'private',
        token: privateToken(),
      });
      if (result && result.statusCode === 200 && result.stream) {
        res.setHeader('Content-Type', result.blob.contentType || 'application/octet-stream');
        if (result.blob.size) res.setHeader('Content-Length', result.blob.size);
        // Filenames are unique per upload, so the content never changes.
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        return Readable.fromWeb(result.stream).pipe(res);
      }
    } catch (e) {
      console.warn(`[images] Blob read failed for ${subdir}/${filename}: ${e.message}`);
    }
  }
  // Local development (no Blob token): serve the file from disk.
  const file = path.join(cfg.UPLOAD_DIR, subdir, filename);
  if (fs.existsSync(file)) {
    res.setHeader('Cache-Control', 'public, max-age=604800');
    return res.sendFile(file);
  }
  return res.status(404).json({ error: 'Image not found' });
}

module.exports = { enabled, isBlobUrl, isApiImageUrl, imageUrl, storeImage, deleteImage, serveImage };
