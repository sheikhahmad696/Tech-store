const express = require('express');
const db = require('../db');
const audit = require('../services/audit');
const { serializeCategory } = require('../services/catalog');
const { requireAdmin } = require('../auth');
const { uploader, removeUpload } = require('../upload');
const { storeImage, deleteImage } = require('../image-store');
const { bad, notFound, nowISO, asyncHandler } = require('../util');

const router = express.Router();
const upload = uploader('categories');

router.get('/', (req, res) => {
  let rows = db.categories.all();
  if (req.user?.role !== 'admin') rows = rows.filter((c) => c.active);
  rows.sort((a, b) => a.name.localeCompare(b.name));
  res.json({ categories: rows.map(serializeCategory) });
});

function check(body, existing) {
  const name = String(body.name !== undefined ? body.name : existing ? existing.name : '').trim();
  if (!name) throw bad('Category name is required');
  const parent_id = Number(body.parent_id !== undefined ? body.parent_id : existing ? existing.parent_id : 0) || 0;
  if (parent_id) {
    const parent = db.categories.find(parent_id);
    if (!parent) throw bad('Parent category not found');
    if (parent.parent_id) throw bad('Subcategories can only be one level deep');
    if (existing && existing.id === parent_id) throw bad('A category cannot be its own parent');
    if (existing && db.categories.count((c) => c.parent_id === existing.id)) throw bad('This category has subcategories, so it cannot become a subcategory');
  }
  if (db.categories.findOne((c) => c.id !== (existing ? existing.id : 0) && c.parent_id === parent_id && c.name.toLowerCase() === name.toLowerCase())) {
    throw bad('A category with this name already exists here');
  }
  return {
    name, parent_id,
    description: String(body.description !== undefined ? body.description : existing ? existing.description : '').trim(),
    active: body.active !== undefined ? !!body.active : existing ? existing.active : true,
  };
}

router.post('/', requireAdmin, (req, res) => {
  const now = nowISO();
  const c = db.categories.insert({ ...check(req.body || {}), created_at: now, updated_at: now });
  audit.log(req.user, c.parent_id ? 'Subcategory created' : 'Category created', 'category', c.id, c.name);
  res.status(201).json({ category: serializeCategory(c) });
});

router.put('/:id', requireAdmin, (req, res) => {
  const old = db.categories.find(req.params.id);
  if (!old) throw notFound('Category not found');
  const patch = check(req.body || {}, old);
  const c = db.categories.update(old.id, { ...patch, updated_at: nowISO() });
  if (old.active && !c.active) { // deactivating a parent hides its subcategories too
    db.categories.where((x) => x.parent_id === c.id).forEach((s) => db.categories.update(s.id, { active: false, updated_at: nowISO() }));
  }
  audit.log(req.user, 'Category updated', 'category', c.id, c.name, old.name !== c.name ? old.name : '', old.name !== c.name ? c.name : '');
  res.json({ category: serializeCategory(c) });
});

router.delete('/:id', requireAdmin, asyncHandler(async (req, res) => {
  const c = db.categories.find(req.params.id);
  if (!c) throw notFound('Category not found');
  if (db.categories.count((x) => x.parent_id === c.id)) throw bad('This category has subcategories. Delete or move them first, or deactivate the category instead.');
  if (db.products.count((p) => p.category_id === c.id || p.subcategory_id === c.id)) throw bad('Products are using this category. Deactivate it instead of deleting.');
  await deleteImage('categories', c.image);
  db.categories.remove(c.id);
  audit.log(req.user, 'Category deleted', 'category', c.id, c.name);
  res.json({ ok: true });
}));

router.post('/:id/image', requireAdmin, upload.single('image'), asyncHandler(async (req, res) => {
  const c = db.categories.find(req.params.id);
  if (!c) { if (req.file) removeUpload('categories', req.file.filename); throw notFound('Category not found'); }
  if (!req.file) throw bad('Choose an image to upload');
  await deleteImage('categories', c.image);
  // Blob URL when configured, bare filename (local disk) in local dev.
  const stored = await storeImage('categories', req.file);
  const updated = db.categories.update(c.id, { image: stored, updated_at: nowISO() });
  audit.log(req.user, 'Category image changed', 'category', c.id, c.name);
  res.json({ category: serializeCategory(updated) });
}));

router.delete('/:id/image', requireAdmin, asyncHandler(async (req, res) => {
  const c = db.categories.find(req.params.id);
  if (!c) throw notFound('Category not found');
  await deleteImage('categories', c.image);
  res.json({ category: serializeCategory(db.categories.update(c.id, { image: '', updated_at: nowISO() })) });
}));

module.exports = router;
