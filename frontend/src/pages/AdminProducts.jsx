import { useEffect, useState } from 'react';
import { api, assetUrl } from '../api';
import { Badge, Empty, ErrorBox, Field, Img, Loading, Modal, PageHead, Pagination, SearchBox, Segmented, useConfirm, useFetch, useToast } from '../ui';
import { StockBadge } from './Catalog';
import { discountLabel, fmtDateTime, money, num, useDebounce } from '../utils';

const emptyTier = () => ({ min: '', max: '', price: '' });

function ImageManager({ productId, onChange }) {
  const toast = useToast();
  const confirm = useConfirm();
  const { data, reload } = useFetch(() => api.get(`/products/${productId}`), [productId]);
  const [busy, setBusy] = useState(false);
  const p = data?.product;

  const act = async (fn, msg) => { setBusy(true); try { await fn(); if (msg) toast.success(msg); reload(); onChange(); } catch (e) { toast.error(e.message); } finally { setBusy(false); } };
  const addFiles = (e) => {
    const files = [...e.target.files]; e.target.value = '';
    if (!files.length) return;
    const fd = new FormData(); files.forEach((f) => fd.append('images', f));
    act(() => api.upload(`/products/${productId}/images`, fd), 'Images uploaded');
  };
  const replace = (file, e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    const fd = new FormData(); fd.append('image', f);
    act(() => api.upload(`/products/${productId}/images/${file}`, fd, 'PUT'), 'Image replaced');
  };
  if (!p) return <Loading />;
  return (
    <div>
      <div className="img-grid">
        {p.images.map((file, i) => (
          <div key={file} className="img-tile">
            <img src={assetUrl(p.image_urls[i])} alt="" />
            {i === 0 && <span className="badge blue main-tag">Main</span>}
            <div className="img-actions">
              {i > 0 && <button disabled={busy} onClick={() => act(() => api.post(`/products/${productId}/images/${file}/primary`))}>Make main</button>}
              <label>Replace<input type="file" accept="image/*" hidden onChange={(e) => replace(file, e)} /></label>
              <button className="danger" disabled={busy} onClick={async () => { if (await confirm({ title: 'Delete image?', message: 'This image will be removed.', danger: true, confirmText: 'Delete' })) act(() => api.del(`/products/${productId}/images/${file}`), 'Image deleted'); }}>Delete</button>
            </div>
          </div>
        ))}
        {p.images.length < 10 && (
          <label className="img-tile add">
            <span>＋<br />Add images</span>
            <input type="file" accept="image/*" multiple hidden onChange={addFiles} />
          </label>
        )}
      </div>
      <p className="muted-text">Up to 10 images (JPG, PNG, WEBP, GIF - 5 MB each). The first image is the main one shown in the catalog. Use them for front, back, packaging, colours...</p>
    </div>
  );
}

function StockHistory({ productId }) {
  const { data, loading } = useFetch(() => api.get('/inventory/movements', { product_id: productId, pageSize: 100 }), [productId]);
  if (loading) return <Loading />;
  if (!data.items.length) return <p className="muted-text">No stock movements yet.</p>;
  return (
    <div className="table-wrap"><table className="table">
      <thead><tr><th>Date</th><th>Type</th><th className="num">Qty</th><th className="num">Balance</th><th>Reference</th></tr></thead>
      <tbody>{data.items.map((m) => <tr key={m.id}><td>{fmtDateTime(m.created_at)}</td><td>{m.type}</td><td className={`num ${m.qty < 0 ? 'text-red' : 'text-green'}`}>{m.qty > 0 ? '+' : ''}{m.qty}</td><td className="num">{m.balance_after}</td><td>{m.reference || m.note}<div className="pmeta">{m.user_name}</div></td></tr>)}</tbody>
    </table></div>
  );
}

function ProductForm({ id, cats, onClose, onSaved }) {
  const toast = useToast();
  const editing = !!id;
  const existing = useFetch(() => (editing ? api.get(`/products/${id}`) : Promise.resolve(null)), [id]);
  const [tab, setTab] = useState('details');
  const [f, setF] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [savedId, setSavedId] = useState(id || null);
  const [selectedImages, setSelectedImages] = useState([]);

  useEffect(() => {
    if (editing && existing.data) {
      const p = existing.data.product;
      setF({ ...p, tiers: p.tiers.length ? p.tiers.map((t) => ({ min: t.min, max: t.max ?? '', price: t.price })) : [emptyTier()] });
    } else if (!editing) {
      setF({ name: '', sku: '', category_id: '', subcategory_id: '', brand: '', description: '', purchase_price: '', selling_price: '', discount_type: 'none', discount_value: '', tiers: [emptyTier()], stock_qty: '', min_stock: 10, active: true });
    }
  }, [existing.data, editing]);

  const handlePickImages = (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    const newItems = files.map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setSelectedImages((prev) => [...prev, ...newItems].slice(0, 10));
  };

  const removeSelectedImage = (index) => {
    setSelectedImages((prev) => {
      const copy = [...prev];
      if (copy[index]?.previewUrl) URL.revokeObjectURL(copy[index].previewUrl);
      copy.splice(index, 1);
      return copy;
    });
  };

  if (!f) return <Modal title="Product" onClose={onClose}><Loading /></Modal>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const top = cats.filter((c) => !c.parent_id && (c.active || c.id === f.category_id));
  const subs = cats.filter((c) => c.parent_id === Number(f.category_id));
  const final = (() => {
    const price = num(f.selling_price);
    if (f.discount_type === 'percent') return price - (price * num(f.discount_value)) / 100;
    if (f.discount_type === 'fixed') return price - num(f.discount_value);
    return price;
  })();

  async function save(close) {
    setErr(''); setBusy(true);
    try {
      const body = { ...f, quantity_tiers: f.discount_type === 'quantity' ? f.tiers.filter((t) => t.min !== '' && t.price !== '').map((t) => ({ min: num(t.min), max: t.max === '' ? null : num(t.max), price: num(t.price) })) : '' };
      delete body.tiers; delete body.images; delete body.image_urls;

      let targetId = savedId;
      if (savedId) {
        await api.put(`/products/${savedId}`, body);
      } else {
        const r = await api.post('/products', body);
        targetId = r.product.id;
        setSavedId(targetId);
      }

      // If user selected images, upload them immediately
      if (selectedImages.length > 0 && targetId) {
        const fd = new FormData();
        selectedImages.forEach((item) => fd.append('images', item.file));
        await api.upload(`/products/${targetId}/images`, fd);
        selectedImages.forEach((item) => URL.revokeObjectURL(item.previewUrl));
        setSelectedImages([]);
      }

      toast.success(editing ? 'Product updated' : 'Product created with pictures!');
      onSaved();
      if (close) onClose(); else setTab('images');
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }

  return (
    <Modal title={editing ? `Edit: ${f.name}` : 'Add product'} onClose={onClose} wide
      footer={tab === 'details' ? <><button className="btn btn-ghost" onClick={onClose}>Close</button><button className="btn btn-primary" disabled={busy} onClick={() => save(true)}>{busy ? 'Saving...' : 'Save Product'}</button></> : <button className="btn btn-primary" onClick={onClose}>Done</button>}>
      <Segmented value={tab} onChange={setTab} options={[{ value: 'details', label: 'Details' }, ...(savedId ? [{ value: 'images', label: 'Images' }, { value: 'stock', label: 'Stock history' }] : [])]} />
      {tab === 'details' && (
        <>
          {err && <div className="alert error">{err}</div>}
          <div className="form-grid">
            <Field label="Product name"><input value={f.name} onChange={set('name')} placeholder="e.g. Wireless Bluetooth Earbuds" /></Field>
            <Field label="Product code / SKU"><input value={f.sku} onChange={set('sku')} placeholder="e.g. WBE-001" /></Field>
            <Field label="Category"><select value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value, subcategory_id: '' })}><option value="">Select...</option>{top.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field label="Subcategory"><select value={f.subcategory_id || ''} onChange={set('subcategory_id')} disabled={!subs.length}><option value="">None</option>{subs.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
            <Field label="Brand"><input value={f.brand} onChange={set('brand')} placeholder="e.g. Anker, Samsung" /></Field>
            <Field label="Status"><select value={String(f.active)} onChange={(e) => setF({ ...f, active: e.target.value === 'true' })}><option value="true">Active</option><option value="false">Inactive</option></select></Field>
            <Field label="Description" full><textarea rows={2} value={f.description} onChange={set('description')} placeholder="Product features and specifications..." /></Field>
            <Field label="Purchase price (Rs.)" hint="Only visible to admins"><input type="number" inputMode="decimal" min="0" value={f.purchase_price} onChange={set('purchase_price')} /></Field>
            <Field label="Selling price (Rs.)"><input type="number" inputMode="decimal" min="0" value={f.selling_price} onChange={set('selling_price')} /></Field>
            <Field label="Discount type"><select value={f.discount_type} onChange={set('discount_type')}><option value="none">No discount</option><option value="percent">Percentage (e.g. 10% OFF)</option><option value="fixed">Fixed amount (e.g. Rs. 100 OFF)</option><option value="quantity">Quantity-based price</option></select></Field>
            {(f.discount_type === 'percent' || f.discount_type === 'fixed') && <Field label={f.discount_type === 'percent' ? 'Discount (%)' : 'Discount (Rs.)'}><input type="number" inputMode="decimal" min="0" value={f.discount_value} onChange={set('discount_value')} /></Field>}
            {f.discount_type !== 'quantity' && <Field label="Final price"><input readOnly value={money(final)} /></Field>}
            {!editing && <Field label="Opening stock"><input type="number" inputMode="numeric" min="0" value={f.stock_qty} onChange={set('stock_qty')} /></Field>}
            {editing && <Field label="Current stock" hint="Change stock from Inventory (Stock In / Stock Out)"><input readOnly value={f.stock_qty} /></Field>}
            <Field label="Minimum stock level" hint="Low-stock warning appears at or below this"><input type="number" inputMode="numeric" min="0" value={f.min_stock} onChange={set('min_stock')} /></Field>
          </div>

          <div style={{ marginTop: '20px', borderTop: '1px solid var(--border-color, #e2e8f0)', paddingTop: '16px' }}>
            <label style={{ fontWeight: 600, display: 'block', marginBottom: '8px' }}>
              Product Pictures / Images <span className="muted-text font-normal">(Select pictures now while adding product)</span>
            </label>
            <div className="img-grid">
              {selectedImages.map((img, idx) => (
                <div key={idx} className="img-tile">
                  <img src={img.previewUrl} alt={`preview-${idx}`} />
                  {idx === 0 && <span className="badge blue main-tag">Main</span>}
                  <div className="img-actions">
                    <button type="button" className="danger" onClick={() => removeSelectedImage(idx)}>Remove</button>
                  </div>
                </div>
              ))}
              {selectedImages.length < 10 && (
                <label className="img-tile add">
                  <span>＋<br />Select pictures</span>
                  <input type="file" accept="image/*" multiple hidden onChange={handlePickImages} />
                </label>
              )}
            </div>
            <p className="muted-text" style={{ marginTop: '6px', fontSize: '13px' }}>
              You can select up to 10 photos (JPG, PNG, WEBP). The first picture will be the main one displayed in your store catalog.
            </p>
          </div>

          {f.discount_type === 'quantity' && (
            <div className="tiers" style={{ marginTop: 20 }}>
              <h4>Quantity price tiers</h4>
              <p className="muted-text">Example: 1-9 at Rs. 1,000 · 10-49 at Rs. 900 · 50+ at Rs. 800 (leave "To" empty for open-ended).</p>
              {f.tiers.map((t, i) => (
                <div key={i} className="tier-row">
                  <input type="number" inputMode="numeric" placeholder="From" value={t.min} onChange={(e) => setF({ ...f, tiers: f.tiers.map((x, j) => (j === i ? { ...x, min: e.target.value } : x)) })} />
                  <input type="number" inputMode="numeric" placeholder="To" value={t.max} onChange={(e) => setF({ ...f, tiers: f.tiers.map((x, j) => (j === i ? { ...x, max: e.target.value } : x)) })} />
                  <input type="number" inputMode="decimal" placeholder="Price each" value={t.price} onChange={(e) => setF({ ...f, tiers: f.tiers.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)) })} />
                  <button className="icon-btn" onClick={() => setF({ ...f, tiers: f.tiers.filter((_, j) => j !== i) })} aria-label="Remove tier">✕</button>
                </div>
              ))}
              <button className="btn btn-sm btn-ghost" onClick={() => setF({ ...f, tiers: [...f.tiers, emptyTier()] })}>+ Add tier</button>
            </div>
          )}
        </>
      )}
      {tab === 'images' && (savedId ? <ImageManager productId={savedId} onChange={onSaved} /> : null)}
      {tab === 'stock' && savedId && <StockHistory productId={savedId} />}
    </Modal>
  );
}

export default function AdminProducts() {
  const toast = useToast();
  const confirm = useConfirm();
  const [q, setQ] = useState('');
  const dq = useDebounce(q);
  const [f, setF] = useState({ category_id: '', active: '' });
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(null); // {id?}
  const cats = useFetch(() => api.get('/categories'), []);
  useEffect(() => setPage(1), [dq, f.category_id, f.active]);
  const list = useFetch(() => api.get('/products', { q: dq, ...f, page, pageSize: 25 }), [dq, f.category_id, f.active, page]);

  async function remove(p) {
    if (!(await confirm({ title: 'Delete product?', message: `"${p.name}" and its images will be deleted. Past orders keep their details. To just hide it from the catalog, set it to Inactive instead.`, danger: true, confirmText: 'Delete' }))) return;
    try { await api.del(`/products/${p.id}`); toast.success('Product deleted'); list.reload(); } catch (e) { toast.error(e.message); }
  }
  const top = (cats.data?.categories || []).filter((c) => !c.parent_id);

  return (
    <>
      <PageHead title="Manage products" subtitle="Prices, discounts, images and stock">
        <button className="btn btn-ghost btn-sm" onClick={() => api.download('/export/products', {}, 'products.xlsx')}>Export Excel</button>
        <button className="btn btn-primary btn-sm" onClick={() => setForm({})}>+ Add product</button>
      </PageHead>
      <div className="toolbar">
        <SearchBox value={q} onChange={setQ} placeholder="Search name, code, brand" />
        <select value={f.category_id} onChange={(e) => setF({ ...f, category_id: e.target.value })}><option value="">All categories</option>{top.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select value={f.active} onChange={(e) => setF({ ...f, active: e.target.value })}><option value="">Any status</option><option value="true">Active</option><option value="false">Inactive</option></select>
      </div>
      {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
      {list.loading && !list.data && <Loading />}
      {list.data && (list.data.items.length === 0 ? <Empty icon="📦" title="No products">Add your first product.</Empty> : (
        <>
          <div className="prod-list">
            {list.data.items.map((p) => (
              <div key={p.id} className="prod-row">
                <Img className="prod-img" src={assetUrl(p.image_urls[0])} alt="" />
                <div className="grow">
                  <strong>{p.name}</strong> {!p.active && <Badge tone="gray">Inactive</Badge>}
                  <div className="pmeta">{p.sku} · {p.category_name}{p.subcategory_name ? ` › ${p.subcategory_name}` : ''}</div>
                  <div className="prod-prices"><strong>{money(p.final_price)}</strong>{p.has_discount && <><s>{money(p.selling_price)}</s><Badge tone="blue">{discountLabel(p)}</Badge></>}<span className="muted-text">cost {money(p.purchase_price)}</span></div>
                  <StockBadge p={p} />
                </div>
                <div className="btn-col">
                  <button className="btn btn-sm btn-ghost" onClick={() => setForm({ id: p.id })}>Edit</button>
                  <button className="btn btn-sm btn-ghost danger" onClick={() => remove(p)}>Delete</button>
                </div>
              </div>
            ))}
          </div>
          <Pagination page={list.data.page} pageSize={list.data.pageSize} total={list.data.total} onChange={setPage} />
        </>
      ))}
      {form && cats.data && <ProductForm id={form.id} cats={cats.data.categories} onClose={() => setForm(null)} onSaved={list.reload} />}
    </>
  );
}
