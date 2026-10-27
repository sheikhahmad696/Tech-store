const db = require('../db');
const seed = require('../seed-data.json');

const DEFAULTS = seed.settings;
const SECRET_KEYS = ['wa_access_token'];

function getAll() {
  const out = { ...DEFAULTS };
  for (const r of db.settings.all()) out[r.key] = r.value;
  if (process.env.WHATSAPP_TOKEN) out.wa_access_token = process.env.WHATSAPP_TOKEN;
  return out;
}

function setMany(patch) {
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in DEFAULTS)) continue;
    const val = typeof v === 'boolean' ? String(v) : String(v ?? '');
    if (db.settings.find(k)) db.settings.update(k, { value: val });
    else db.settings.insert({ key: k, value: val });
  }
}

/** Make sure every key exists in the Settings sheet so it is visible/editable in Excel */
function ensureDefaults() {
  for (const [k, v] of Object.entries(DEFAULTS)) {
    if (!db.settings.find(k)) db.settings.insert({ key: k, value: v });
  }
}

/** Settings for the admin screen: secrets are never sent back to the browser */
function forAdmin() {
  const s = getAll();
  const out = { ...s };
  for (const k of SECRET_KEYS) { out[k + '_set'] = !!s[k]; out[k] = ''; }
  return out;
}

function publicInfo() {
  const s = getAll();
  return {
    company_name: s.company_name,
    tax_percent: Number(s.tax_percent) || 0,
    tax_label: s.tax_label,
    logo_url: s.logo ? `/uploads/branding/${s.logo}` : '/api/branding/logo',
  };
}

module.exports = { getAll, setMany, ensureDefaults, forAdmin, publicInfo, DEFAULTS, SECRET_KEYS };
