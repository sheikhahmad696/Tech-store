const express = require('express');
const db = require('../db');
const audit = require('../services/audit');
const { PERMISSIONS, DEFAULT_TEAM_PERMS, hashPassword, validatePassword, publicUser } = require('../auth');
const { bad, notFound, nowISO } = require('../util');

const router = express.Router(); // mounted behind authenticate + requireAdmin

const validPerms = (list) => (Array.isArray(list) ? list : []).filter((p) => PERMISSIONS.some((x) => x.key === p));
const dupe = (field, value, exceptId) => db.users.findOne((u) => u.id !== exceptId && String(u[field]).toLowerCase() === String(value).toLowerCase());
const activeAdmins = (exceptId) => db.users.count((u) => u.role === 'admin' && u.active && u.id !== exceptId);

router.get('/', (req, res) => {
  const orders = db.orders.rows;
  const users = db.users.all().map((u) => ({ ...publicUser(u), order_count: orders.filter((o) => o.user_id === u.id).length }));
  res.json({ users, permissions: PERMISSIONS, default_permissions: DEFAULT_TEAM_PERMS });
});

router.post('/', (req, res) => {
  const b = req.body || {};
  const name = String(b.name || '').trim();
  const email = String(b.email || '').trim().toLowerCase();
  const username = String(b.username || email.split('@')[0] || '').trim().toLowerCase();
  if (!name) throw bad('Name is required');
  if (!/^\S+@\S+\.\S+$/.test(email)) throw bad('Enter a valid email address');
  if (!/^[a-z0-9._-]{3,}$/.test(username)) throw bad('Username must be at least 3 letters/numbers (no spaces)');
  if (dupe('email', email)) throw bad('A user with this email already exists');
  if (dupe('username', username)) throw bad('This username is already taken');
  validatePassword(b.password);
  const role = b.role === 'admin' ? 'admin' : 'team';
  const now = nowISO();
  const u = db.users.insert({
    name, username, email, password_hash: hashPassword(b.password), role,
    permissions: role === 'admin' ? '' : validPerms(b.permissions || DEFAULT_TEAM_PERMS).join(','),
    active: true, token_version: 1, created_at: now, updated_at: now,
  });
  audit.log(req.user, 'User created', 'user', u.id, `${u.name} (${u.email}) as ${u.role}`);
  res.status(201).json({ user: publicUser(u) });
});

router.put('/:id', (req, res) => {
  const u = db.users.find(req.params.id);
  if (!u) throw notFound('User not found');
  const b = req.body || {};
  const patch = { updated_at: nowISO() };
  if (b.name !== undefined) { patch.name = String(b.name).trim(); if (!patch.name) throw bad('Name is required'); }
  if (b.email !== undefined) {
    patch.email = String(b.email).trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(patch.email)) throw bad('Enter a valid email address');
    if (dupe('email', patch.email, u.id)) throw bad('A user with this email already exists');
  }
  if (b.username !== undefined) {
    patch.username = String(b.username).trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,}$/.test(patch.username)) throw bad('Username must be at least 3 letters/numbers (no spaces)');
    if (dupe('username', patch.username, u.id)) throw bad('This username is already taken');
  }
  const role = b.role !== undefined ? (b.role === 'admin' ? 'admin' : 'team') : u.role;
  const active = b.active !== undefined ? !!b.active : u.active;
  if (u.id === req.user.id && (role !== 'admin' || !active)) throw bad('You cannot remove your own admin access or deactivate yourself');
  if (u.role === 'admin' && (role !== 'admin' || !active) && activeAdmins(u.id) === 0) throw bad('At least one active admin is required');
  patch.role = role;
  patch.active = active;
  if (b.permissions !== undefined) patch.permissions = role === 'admin' ? '' : validPerms(b.permissions).join(',');
  else if (role === 'team' && u.role === 'admin') patch.permissions = DEFAULT_TEAM_PERMS.join(',');
  if (b.password) { validatePassword(b.password); patch.password_hash = hashPassword(b.password); }
  // sign the user out of all devices when access changes
  if (!active || role !== u.role || b.password || (b.permissions !== undefined && patch.permissions !== u.permissions)) patch.token_version = u.token_version + 1;
  const updated = db.users.update(u.id, patch);
  const action = u.active && !active ? 'User deactivated' : !u.active && active ? 'User activated' : 'User updated';
  audit.log(req.user, action, 'user', u.id, `${updated.name} (${updated.email})`);
  if (patch.permissions !== undefined && patch.permissions !== u.permissions) audit.log(req.user, 'User permissions changed', 'user', u.id, updated.name, u.permissions, patch.permissions);
  res.json({ user: publicUser(updated) });
});

router.delete('/:id', (req, res) => {
  const u = db.users.find(req.params.id);
  if (!u) throw notFound('User not found');
  if (u.id === req.user.id) throw bad('You cannot delete your own account');
  if (u.role === 'admin' && u.active && activeAdmins(u.id) === 0) throw bad('At least one active admin is required');
  db.users.remove(u.id);
  audit.log(req.user, 'User deleted', 'user', u.id, `${u.name} (${u.email})`);
  res.json({ ok: true });
});

module.exports = router;
