const crypto = require('crypto');
const express = require('express');
const db = require('../db');
const audit = require('../services/audit');
const { sendMail } = require('../mailer');
const { authenticate, checkPassword, hashPassword, validatePassword, signToken, publicUser } = require('../auth');
const { asyncHandler, HttpError, bad, nowISO } = require('../util');
const { PUBLIC_URL } = require('../config');

const router = express.Router();

// --- very small brute-force guard: 6 failed attempts / 15 min per IP + account
const attempts = new Map();
const WINDOW = 15 * 60 * 1000;
function throttle(key) {
  const a = attempts.get(key);
  if (a && Date.now() - a.first < WINDOW && a.count >= 6) throw new HttpError(429, 'Too many failed attempts. Please wait 15 minutes and try again.');
}
function fail(key) {
  const a = attempts.get(key);
  if (!a || Date.now() - a.first >= WINDOW) attempts.set(key, { count: 1, first: Date.now() });
  else a.count += 1;
}

const findByLogin = (id) => {
  const v = String(id || '').trim().toLowerCase();
  return v ? db.users.findOne((u) => u.email.toLowerCase() === v || u.username.toLowerCase() === v) : null;
};

router.post('/login', (req, res) => {
  const { identifier, password } = req.body || {};
  const key = `${req.ip}|${String(identifier || '').toLowerCase()}`;
  throttle(key);
  const user = findByLogin(identifier);
  if (!user || !checkPassword(password, user.password_hash)) { fail(key); throw new HttpError(401, 'Incorrect email/username or password'); }
  if (!user.active) throw new HttpError(403, 'This account has been deactivated. Please contact the administrator.');
  attempts.delete(key);
  const u = db.users.update(user.id, { last_login: nowISO() });
  audit.log(u, 'User logged in', 'user', u.id, u.email);
  res.json({ token: signToken(u), user: publicUser(u) });
});

router.get('/me', authenticate, (req, res) => res.json({ user: publicUser(req.user) }));

router.post('/logout', authenticate, (req, res) => {
  if (req.body && req.body.all) db.users.update(req.user.id, { token_version: req.user.token_version + 1 });
  res.json({ ok: true });
});

router.post('/change-password', authenticate, (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (!checkPassword(current_password, req.user.password_hash)) throw bad('Your current password is incorrect');
  validatePassword(new_password);
  if (current_password === new_password) throw bad('Choose a different password from the current one');
  const u = db.users.update(req.user.id, { password_hash: hashPassword(new_password), token_version: req.user.token_version + 1, updated_at: nowISO() });
  audit.log(u, 'Password changed', 'user', u.id, u.email);
  res.json({ ok: true, token: signToken(u) }); // other devices are signed out, this one stays signed in
});

router.post('/forgot-password', asyncHandler(async (req, res) => {
  const user = findByLogin((req.body || {}).identifier);
  if (user && user.active) {
    const token = crypto.randomBytes(32).toString('hex');
    db.users.update(user.id, { reset_token_hash: crypto.createHash('sha256').update(token).digest('hex'), reset_expires: new Date(Date.now() + 60 * 60 * 1000).toISOString() });
    const link = `${PUBLIC_URL}/reset-password?token=${token}`;
    try { await sendMail({ to: user.email, subject: 'Reset your TechShop password', text: `Hello ${user.name},\n\nUse this link to choose a new password (valid for 1 hour):\n${link}\n\nIf you did not ask for this, ignore this email.` }); } catch (e) { console.error('[mail] failed:', e.message); }
    audit.log(user, 'Password reset requested', 'user', user.id, user.email);
  }
  res.json({ ok: true, message: 'If that account exists, a reset link has been sent. If email is not set up, ask the administrator to reset your password.' });
}));

router.post('/reset-password', (req, res) => {
  const { token, password } = req.body || {};
  validatePassword(password);
  const hash = crypto.createHash('sha256').update(String(token || '')).digest('hex');
  const user = db.users.findOne((u) => u.reset_token_hash && u.reset_token_hash === hash);
  if (!user || !user.reset_expires || new Date(user.reset_expires) < new Date()) throw bad('This reset link is invalid or has expired');
  db.users.update(user.id, { password_hash: hashPassword(password), reset_token_hash: '', reset_expires: '', token_version: user.token_version + 1, updated_at: nowISO() });
  audit.log(user, 'Password reset completed', 'user', user.id, user.email);
  res.json({ ok: true });
});

module.exports = router;
