const express = require('express');
const db = require('../db');
const audit = require('../services/audit');
const inventory = require('../services/inventory');
const { serializeProduct, normalizeProduct, imageList } = require('../services/catalog');
const { computeFinalPrice } = require('../pricing');
const { requireAdmin } = require('../auth');
const { uploader, removeUpload } = require('../upload');
const { storeImage, deleteImage } = require('../image-store');
const { bad, notFound, nowISO, num, round2, includesCI, paginate, asyncHandler } = require('../util');

const router = express.Router();
const upload = uploader('products', { maxFiles: 10 });
const MAX_IMAGES = 10;

router.get('/meta/brands', (req, res) => {
  const admin = req.user?.role === 'admin';
  const brands = [...new Set(db.products.rows.filter((p) => admin || p.active).map((p) => p.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  res.json({ brands });
});

router.get('/', (req, res) => {
  const admin = req.user?.role === 'admin';
  const q = req.query;
  const cats = new Map(db.categories.rows.map((c) => [c.id, c.name]));
  let rows = db.products.all();
  if (!admin) rows = rows.filter((p) => p.active);
  else if (q.active === 'true') rows = rows.filter((p) => p.active);
  else if (q.active === 'false') rows = rows.filter((p) => !p.active);
  if (q.q) {
    const words = String(q.q).trim().split(/\s+/);
    rows = rows.filter((p) => words.every((w) => includesCI(p.name, w) || includesCI(p.sku, w) || includesCI(p.brand, w) || includesCI(cats.get(p.category_id), w) || includesCI(cats.get(p.subcategory_id), w)));
  }
  if (q.category_id) rows = rows.filter((p) => p.category_id === Number(q.category_id));
  if (q.subcategory_id) rows = rows.filter((p) => p.subcategory_id === Number(q.subcategory_id));
  if (q.brand) rows = rows.filter((p) => p.brand.toLowerCase() === String(q.brand).toLowerCase());
  if (q.min_price) rows = rows.filter((p) => p.final_price >= num(q.min_price));
  if (q.max_price) rows = rows.filter((p) => p.final_price <= num(q.max_price));
  if (q.stock === 'in') rows = rows.filter((p) => p.stock_qty > 0);
  else if (q.stock === 'out') rows = rows.filter((p) => p.stock_qty <= 0);
  else if (q.stock === 'low') rows = rows.filter((p) => p.stock_qty > 0 && p.stock_qty <= p.min_stock);
  if (q.discount === 'yes') rows = rows.filter((p) => p.discount_type !== 'none');
  const sorters = {
    name: (a, b) => a.name.localeCompare(b.name),
    price_asc: (a, b) => a.final_price - b.final_price,
    price_desc: (a, b) => b.final_price - a.final_price,
    newest: (a, b) => b.id - a.id,
    stock: (a, b) => a.stock_qty - b.stock_qty,
  };
  rows.sort(sorters[q.sort] || sorters.name);
  const page = paginate(rows, q.page, q.pageSize);
  page.items = page.items.map((p) => serializeProduct(p, admin));
  res.json(page);
});

router.get('/:id', (req, res) => {
  const p = db.products.find(req.params.id);
  const admin = req.user?.role === 'admin';
  if (!p || (!p.active && !admin)) throw notFound('Product not found');
  res.json({ product: serializeProduct(p, admin) });
});

const skuTaken = (sku, exceptId) => db.products.findOne((p) => p.id !== exceptId && p.sku.toLowerCase() === sku.toLowerCase());

router.post('/', requireAdmin, upload.array('images', MAX_IMAGES), asyncHandler(async (req, res) => {
  const f = normalizeProduct(req.body || {}, null);
  if (skuTaken(f.sku)) throw bad(`Product code "${f.sku}" is already used by another product`);
  const opening = Math.max(0, Math.floor(num((req.body || {}).stock_qty)));
  const now = nowISO();
  // Uploaded files go to Blob (public URL stored) when configured, or stay
  // on local disk (bare filename stored) in local dev — see image-store.js.
  const fileNames = [];
  for (const file of req.files || []) fileNames.push(await storeImage('products', file));
  const row = { ...f, images: fileNames.join(','), stock_qty: opening, created_at: now, updated_at: now };
  row.final_price = computeFinalPrice(row);
  const p = db.products.insert(row);
  if (opening > 0) {
    db.stock_movements.insert({ created_at: now, product_id: p.id, sku: p.sku, product_name: p.name, type: 'INITIAL', qty: opening, balance_after: opening, note: 'Opening stock', user_id: req.user.id, user_name: req.user.name });
  }
  audit.log(req.user, 'Product created', 'product', p.id, `${p.name} (${p.sku}) - Rs. ${p.selling_price}`);
  res.status(201).json({ product: serializeProduct(p, true) });
}));

router.put('/:id', requireAdmin, (req, res) => {
  const old = db.products.find(req.params.id);
  if (!old) throw notFound('Product not found');
  const f = normalizeProduct(req.body || {}, old);
  if (skuTaken(f.sku, old.id)) throw bad(`Product code "${f.sku}" is already used by another product`);
  const next = { ...old, ...f };
  const p = db.products.update(old.id, { ...f, final_price: computeFinalPrice(next), updated_at: nowISO() });

  const label = `${p.name} (${p.sku})`;
  if (old.selling_price !== p.selling_price) audit.log(req.user, 'Product price changed', 'product', p.id, label, `Rs. ${old.selling_price}`, `Rs. ${p.selling_price}`);
  if (old.purchase_price !== p.purchase_price) audit.log(req.user, 'Product purchase price changed', 'product', p.id, label, `Rs. ${old.purchase_price}`, `Rs. ${p.purchase_price}`);
  const discOf = (x) => (x.discount_type === 'none' ? 'none' : x.discount_type === 'quantity' ? `quantity: ${x.quantity_tiers}` : `${x.discount_type}: ${x.discount_value}`);
  if (discOf(old) !== discOf(p)) audit.log(req.user, 'Discount changed', 'product', p.id, label, discOf(old), discOf(p));
  const others = ['name', 'sku', 'category_id', 'subcategory_id', 'brand', 'description', 'min_stock', 'active'].filter((k) => old[k] !== p[k]);
  if (others.length) audit.log(req.user, 'Product updated', 'product', p.id, `${label}: ${others.join(', ')}`);
  res.json({ product: serializeProduct(p, true) });
});

router.delete('/:id', requireAdmin, asyncHandler(async (req, res) => {
  const p = db.products.find(req.params.id);
  if (!p) throw notFound('Product not found');
  for (const f of imageList(p)) await deleteImage('products', f);
  db.products.remove(p.id);
  audit.log(req.user, 'Product deleted', 'product', p.id, `${p.name} (${p.sku})`);
  res.json({ ok: true });
}));

// ---------- images ----------
const saveImages = (p, list) => db.products.update(p.id, { images: list.join(','), updated_at: nowISO() });

router.post('/:id/images', requireAdmin, upload.array('images', MAX_IMAGES), asyncHandler(async (req, res) => {
  const p = db.products.find(req.params.id);
  const files = req.files || [];
  if (!p) { files.forEach((f) => removeUpload('products', f.filename)); throw notFound('Product not found'); }
  if (!files.length) throw bad('Choose at least one image');
  const list = imageList(p);
  if (list.length + files.length > MAX_IMAGES) { files.forEach((f) => removeUpload('products', f.filename)); throw bad(`A product can have up to ${MAX_IMAGES} images`); }
  const stored = [];
  for (const file of files) stored.push(await storeImage('products', file));
  const updated = saveImages(p, [...list, ...stored]);
  audit.log(req.user, 'Product images added', 'product', p.id, `${p.name}: ${stored.length} image(s)`);
  res.json({ product: serializeProduct(updated, true) });
}));

router.put('/:id/images/:file', requireAdmin, upload.single('image'), asyncHandler(async (req, res) => { // replace one image
  const p = db.products.find(req.params.id);
  const list = p ? imageList(p) : [];
  const i = list.indexOf(req.params.file);
  if (!p || i < 0) { if (req.file) removeUpload('products', req.file.filename); throw notFound('Image not found'); }
  if (!req.file) throw bad('Choose an image');
  await deleteImage('products', list[i]);
  list[i] = await storeImage('products', req.file);
  const updated = saveImages(p, list);
  audit.log(req.user, 'Product image replaced', 'product', p.id, p.name);
  res.json({ product: serializeProduct(updated, true) });
}));

router.post('/:id/images/:file/primary', requireAdmin, (req, res) => {
  const p = db.products.find(req.params.id);
  const list = p ? imageList(p) : [];
  if (!p || !list.includes(req.params.file)) throw notFound('Image not found');
  res.json({ product: serializeProduct(saveImages(p, [req.params.file, ...list.filter((f) => f !== req.params.file)]), true) });
});

router.delete('/:id/images/:file', requireAdmin, asyncHandler(async (req, res) => {
  const p = db.products.find(req.params.id);
  const list = p ? imageList(p) : [];
  if (!p || !list.includes(req.params.file)) throw notFound('Image not found');
  await deleteImage('products', req.params.file);
  const updated = saveImages(p, list.filter((f) => f !== req.params.file));
  audit.log(req.user, 'Product image deleted', 'product', p.id, p.name);
  res.json({ product: serializeProduct(updated, true) });
}));

module.exports = router;
