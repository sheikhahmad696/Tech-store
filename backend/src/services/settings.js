const db = require('../db');

// Default shop/invoice settings. These values used to live in
// seed-data.json; they were moved here verbatim when that demo-data file
// was deleted so the settings defaults survive without it. Values are
// unchanged — edit them in the Settings UI, not here.
const DEFAULTS = {
  company_name: 'TechShop Mobile & Tech Accessories',
  company_address: 'Shop #12, Tech Plaza, Blue Area, Islamabad',
  company_phone: '+92 310 5662767 | +92 328 7618114',
  company_email: 'sales@techshop.pk',
  company_web: 'www.techshop.pk',
  logo: '',
  invoice_prefix: 'TS',
  order_prefix: 'TS',
  order_start: '10001',
  tax_label: 'Sales Tax / GST',
  tax_percent: '0',
  bank_name: 'Meezan Bank Ltd.',
  account_title: 'TechShop Traders',
  iban: 'PK36MEZN0000000000',
  wallet: 'EasyPaisa / JazzCash: 0300-000000',
  terms: '1. 7-days checking warranty on accessories (original box required).\n2. Official invoice must be presented for any claim or exchange.\n3. No return or refund without sales receipt.',
  footer: 'Thank you for shopping with TechShop! Visit again for original tech accessories.',
  signature_label: 'Authorized Signature & Stamp',
  wa_enabled: 'false',
  wa_phone_number_id: '',
  wa_access_token: '',
  wa_api_version: 'v20.0',
  wa_template_name: '',
  wa_template_lang: 'en',
  wa_country_code: '92',
  wa_message: 'TechShop Order #{order_no}\n\nYour order has been placed successfully.\nTotal: Rs. {total}\n\nInvoice attached.',
};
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
