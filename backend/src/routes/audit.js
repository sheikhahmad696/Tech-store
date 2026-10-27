const express = require('express');
const db = require('../db');
const { includesCI, paginate, localDate } = require('../util');

const router = express.Router(); // admin only

router.get('/', (req, res) => {
  const q = req.query;
  let rows = db.audit_log.all();
  if (q.action) rows = rows.filter((r) => r.action === q.action);
  if (q.entity) rows = rows.filter((r) => r.entity === q.entity);
  if (q.user_id) rows = rows.filter((r) => r.user_id === Number(q.user_id));
  if (q.from) rows = rows.filter((r) => localDate(r.created_at) >= q.from);
  if (q.to) rows = rows.filter((r) => localDate(r.created_at) <= q.to);
  if (q.q) rows = rows.filter((r) => includesCI(r.details, q.q) || includesCI(r.user_name, q.q) || includesCI(r.action, q.q) || includesCI(r.old_value, q.q) || includesCI(r.new_value, q.q));
  rows.sort((a, b) => b.id - a.id);
  res.json(paginate(rows, q.page, q.pageSize || 50));
});

router.get('/actions', (req, res) => {
  res.json({ actions: [...new Set(db.audit_log.rows.map((r) => r.action))].sort() });
});

module.exports = router;
