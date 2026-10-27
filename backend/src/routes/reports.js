const express = require('express');
const reports = require('../services/reports');
const { bad } = require('../util');

const router = express.Router(); // admin only

router.get('/dashboard', (req, res) => res.json(reports.dashboard()));

router.get('/:name', (req, res) => {
  const fn = reports[req.params.name];
  if (!['sales', 'products', 'users', 'shopkeepers'].includes(req.params.name)) throw bad('Unknown report');
  const { from, to, group } = req.query;
  res.json(fn({ from, to, group: ['day', 'week', 'month'].includes(group) ? group : 'day' }));
});

module.exports = router;
