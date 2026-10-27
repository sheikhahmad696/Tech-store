const express = require('express');
const exporter = require('../services/exporter');
const audit = require('../services/audit');
const { asyncHandler } = require('../util');

const router = express.Router(); // admin only

router.get('/:type', asyncHandler(async (req, res) => {
  audit.log(req.user, 'Data exported', 'export', req.params.type, `${req.params.type}${req.query.name ? ' / ' + req.query.name : ''} (${req.query.format === 'csv' ? 'CSV' : 'Excel'})`);
  await exporter.send(res, req.params.type, req.query);
}));

module.exports = router;
