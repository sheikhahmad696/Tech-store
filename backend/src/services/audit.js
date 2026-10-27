const db = require('../db');
const { nowISO } = require('../util');

const str = (v) => (v === undefined || v === null ? '' : typeof v === 'string' ? v : JSON.stringify(v));

/** log(user, 'Product price changed', 'product', 12, 'Type-C Cable', 800, 750) */
function log(user, action, entity, entityId, details = '', oldValue, newValue) {
  db.audit_log.insert({
    created_at: nowISO(),
    user_id: user ? user.id : 0,
    user_name: user ? user.name : 'System',
    action,
    entity,
    entity_id: str(entityId),
    details: str(details),
    old_value: str(oldValue),
    new_value: str(newValue),
  });
}

module.exports = { log };
