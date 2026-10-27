const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const db = require('./db');
const { JWT_SECRET, JWT_EXPIRES } = require('./config');
const { HttpError, forbidden } = require('./util');

const PERMISSIONS = [
  { key: 'create_orders', label: 'Create orders' },
  { key: 'add_shopkeepers', label: 'Add new shopkeepers' },
  { key: 'edit_shopkeepers', label: 'Edit shopkeepers' },
  { key: 'generate_invoices', label: 'Generate / download invoices' },
  { key: 'send_whatsapp', label: 'Send invoices on WhatsApp' },
];
const DEFAULT_TEAM_PERMS = ['create_orders', 'add_shopkeepers', 'generate_invoices', 'send_whatsapp'];

const permList = (u) => (u.role === 'admin' ? PERMISSIONS.map((p) => p.key) : String(u.permissions || '').split(',').map((s) => s.trim()).filter(Boolean));
const hasPerm = (u, p) => u.role === 'admin' || permList(u).includes(p);

const hashPassword = (pw) => bcrypt.hashSync(pw, 10);
const checkPassword = (pw, hash) => bcrypt.compareSync(String(pw || ''), hash || '');

function validatePassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8) throw new HttpError(400, 'Password must be at least 8 characters long');
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) throw new HttpError(400, 'Password must contain letters and numbers');
}

const signToken = (u) => jwt.sign({ sub: u.id, tv: u.token_version, role: u.role }, JWT_SECRET, { expiresIn: JWT_EXPIRES });

const publicUser = (u) => ({
  id: u.id, name: u.name, username: u.username, email: u.email, role: u.role,
  permissions: permList(u), active: u.active, created_at: u.created_at, last_login: u.last_login,
});

function authenticate(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return next(new HttpError(401, 'Please sign in'));
  let payload;
  try { payload = jwt.verify(token, JWT_SECRET); } catch { return next(new HttpError(401, 'Your session has expired. Please sign in again')); }
  const user = db.users.find(payload.sub);
  if (!user || !user.active) return next(new HttpError(401, 'This account is not active'));
  if (user.token_version !== payload.tv) return next(new HttpError(401, 'Your session has ended. Please sign in again'));
  req.user = user;
  next();
}

function optionalAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return next();
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = db.users.find(payload.sub);
    if (user && user.active && user.token_version === payload.tv) {
      req.user = user;
    }
  } catch {}
  next();
}

const requireAdmin = (req, res, next) => (req.user && req.user.role === 'admin' ? next() : next(forbidden('Admin access only')));
const requirePerm = (perm) => (req, res, next) => (req.user && hasPerm(req.user, perm) ? next() : next(forbidden()));

module.exports = {
  PERMISSIONS, DEFAULT_TEAM_PERMS, permList, hasPerm, hashPassword, checkPassword,
  validatePassword, signToken, publicUser, authenticate, optionalAuth, requireAdmin, requirePerm,
};
