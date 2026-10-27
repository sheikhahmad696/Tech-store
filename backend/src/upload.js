const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const { UPLOAD_DIR } = require('./config');
const { HttpError } = require('./util');

const ALL = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif' };
const LOGO = { 'image/jpeg': '.jpg', 'image/png': '.png' }; // PDF invoices embed PNG/JPG only

function uploader(subdir, { maxFiles = 1, allowed = ALL } = {}) {
  return multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => cb(null, path.join(UPLOAD_DIR, subdir)),
      filename: (req, file, cb) => cb(null, `${Date.now()}-${crypto.randomBytes(4).toString('hex')}${allowed[file.mimetype]}`),
    }),
    fileFilter: (req, file, cb) => (allowed[file.mimetype] ? cb(null, true)
      : cb(new HttpError(400, allowed === LOGO ? 'Logo must be a PNG or JPG image' : 'Only JPG, PNG, WEBP or GIF images are allowed'))),
    limits: { fileSize: 5 * 1024 * 1024, files: maxFiles },
  });
}

function removeUpload(subdir, filename) {
  if (!filename) return;
  const p = path.join(UPLOAD_DIR, subdir, path.basename(filename));
  try { fs.unlinkSync(p); } catch { /* already gone */ }
}

module.exports = { uploader, removeUpload, LOGO };
