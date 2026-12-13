const db = require('../db');
const { imageUrl } = require('../image-store');
const { parseTiers, serializeTiers } = require('../pricing');
const { bad, num, round2 } = require('../util');

const DISCOUNT_TYPES = ['none', 'percent', 'fixed', 'quantity'];

function nextShopkeeperCode() {
  let max = 0;
  for (const s of db.shopkeepers.rows) max = Math.max(max, parseInt(String(s.code).replace(/\D/g, ''), 10) || 0);
  return `CUST-${String(max + 1).padStart(2, '0')}`;
}

const imageList = (p) => (p.images ? String(p.images).split(',').map((s) => s.trim()).filter(Boolean) : []);

function serializeProduct(p, admin) {
  const images = imageList(p);
  const cat = db.categories.find(p.category_id);
  const sub = p.subcategory_id ? db.categories.find(p.subcategory_id) : null;
  const o = {
    ...p,
    images,
    // Stored values are a mix: full https Blob URLs (new / Vercel) and bare
    // filenames (legacy / local dev). Blob URLs are used as-is, filenames
    // are served from /uploads as before.
    image_urls: images.map((f) => imageUrl('products', f)),
    tiers: parseTiers(p.quantity_tiers),
    category_name: cat ? cat.name : '',
    subcategory_name: sub ? sub.name : '',
    has_discount: p.discount_type !== 'none',
  };
  if (!admin) delete o.purchase_price;
  return o;
}

function serializeCategory(c) {
  return {
    ...c,
    image_url: c.image ? imageUrl('categories', c.image) : '',
    product_count: db.products.count((p) => p.category_id === c.id || p.subcategory_id === c.id),
  };
}

/** Validate + normalise product form data. `existing` supplies values for fields not sent. */
function normalizeProduct(body, existing) {
  const get = (k, d = '') => (body[k] !== undefined ? body[k] : existing ? existing[k] : d);
  const name = String(get('name')).trim();
  const sku = String(get('sku')).trim();
  if (!name) throw bad('Product name is required');
  if (!sku) throw bad('Product code / SKU is required');

  const category_id = Number(get('category_id', 0)) || 0;
  const cat = db.categories.find(category_id);
  if (!cat || cat.parent_id) throw bad('Please choose a category');
  const subcategory_id = Number(get('subcategory_id', 0)) || 0;
  if (subcategory_id) {
    const sub = db.categories.find(subcategory_id);
    if (!sub || sub.parent_id !== category_id) throw bad('The subcategory does not belong to the selected category');
  }

  const selling_price = round2(num(get('selling_price', 0)));
  const purchase_price = round2(num(get('purchase_price', 0)));
  if (selling_price < 0 || purchase_price < 0) throw bad('Prices cannot be negative');

  const discount_type = String(get('discount_type', 'none'));
  if (!DISCOUNT_TYPES.includes(discount_type)) throw bad('Unknown discount type');
  let discount_value = round2(num(get('discount_value', 0)));
  let quantity_tiers = '';
  if (discount_type === 'percent') {
    if (discount_value < 0 || discount_value > 100) throw bad('Percentage discount must be between 0 and 100');
  } else if (discount_type === 'fixed') {
    if (discount_value < 0 || discount_value > selling_price) throw bad('Fixed discount cannot be more than the selling price');
  } else discount_value = 0;
  if (discount_type === 'quantity') {
    const raw = get('quantity_tiers', '');
    quantity_tiers = Array.isArray(raw) ? serializeTiers(raw) : serializeTiers(parseTiers(raw));
    const tiers = parseTiers(quantity_tiers);
    if (!tiers.length) throw bad('Add at least one quantity price tier (for example 10-49 at Rs. 900)');
    tiers.forEach((t, i) => {
      if (t.max !== null && t.max < t.min) throw bad(`Tier ${t.min}-${t.max} is invalid`);
      if (i > 0) {
        const prev = tiers[i - 1];
        if (prev.max === null || t.min <= prev.max) throw bad('Quantity tiers overlap. Each range must start after the previous one ends');
      }
    });
  }

  return {
    name, sku, category_id, subcategory_id,
    brand: String(get('brand')).trim(), description: String(get('description')).trim(),
    purchase_price, selling_price, discount_type, discount_value, quantity_tiers,
    min_stock: Math.max(0, Math.floor(num(get('min_stock', 0)))),
    active: body.active !== undefined ? body.active === true || body.active === 'true' : existing ? existing.active : true,
  };
}

module.exports = { nextShopkeeperCode, serializeProduct, serializeCategory, normalizeProduct, imageList, DISCOUNT_TYPES };
