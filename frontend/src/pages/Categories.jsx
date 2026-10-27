import { useState } from 'react';
import { api, assetUrl } from '../api';
import { Badge, ErrorBox, Field, Img, Loading, Modal, PageHead, useConfirm, useFetch, useToast } from '../ui';

function CategoryForm({ initial, parents, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({ name: initial?.name || '', parent_id: initial?.parent_id || '', description: initial?.description || '', active: initial?.active ?? true });
  const [file, setFile] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function save() {
    setErr(''); setBusy(true);
    try {
      const body = { ...f, parent_id: Number(f.parent_id) || 0 };
      const r = initial?.id ? await api.put(`/categories/${initial.id}`, body) : await api.post('/categories', body);
      if (file) { const fd = new FormData(); fd.append('image', file); await api.upload(`/categories/${r.category.id}/image`, fd); }
      toast.success('Saved'); onSaved();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <Modal title={initial?.id ? 'Edit category' : initial?.parent_id ? 'Add subcategory' : 'Add category'} onClose={onClose}
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving...' : 'Save'}</button></>}>
      {err && <div className="alert error">{err}</div>}
      <div className="form-stack">
        <Field label="Name"><input autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Parent category" hint="Leave empty for a main category"><select value={f.parent_id} onChange={(e) => setF({ ...f, parent_id: e.target.value })}><option value="">None (main category)</option>{parents.filter((p) => p.id !== initial?.id).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field label="Description"><input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
        <Field label="Image"><input type="file" accept="image/*" onChange={(e) => setFile(e.target.files[0])} /></Field>
        <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active</label>
      </div>
    </Modal>
  );
}

export default function Categories() {
  const toast = useToast();
  const confirm = useConfirm();
  const { data, loading, error, reload } = useFetch(() => api.get('/categories'), []);
  const [form, setForm] = useState(null);
  const all = data?.categories || [];
  const top = all.filter((c) => !c.parent_id);

  async function remove(c) {
    if (!(await confirm({ title: 'Delete category?', message: `"${c.name}" will be deleted. Categories that contain products must be deactivated instead.`, danger: true, confirmText: 'Delete' }))) return;
    try { await api.del(`/categories/${c.id}`); toast.success('Deleted'); reload(); } catch (e) { toast.error(e.message); }
  }
  async function toggle(c) { try { await api.put(`/categories/${c.id}`, { active: !c.active }); reload(); } catch (e) { toast.error(e.message); } }

  const Row = ({ c, sub }) => (
    <div className={`cat-row${sub ? ' sub' : ''}`}>
      {!sub && <Img className="cat-img" src={assetUrl(c.image_url)} fallback="🗂️" />}
      <div className="grow"><strong>{c.name}</strong> {!c.active && <Badge tone="gray">Inactive</Badge>}<div className="muted-text">{c.product_count} product{c.product_count === 1 ? '' : 's'}</div></div>
      <div className="btn-row">
        {!sub && <button className="btn btn-sm btn-ghost" onClick={() => setForm({ parent_id: c.id })}>+ Sub</button>}
        <button className="btn btn-sm btn-ghost" onClick={() => setForm(c)}>Edit</button>
        <button className="btn btn-sm btn-ghost" onClick={() => toggle(c)}>{c.active ? 'Deactivate' : 'Activate'}</button>
        <button className="btn btn-sm btn-ghost danger" onClick={() => remove(c)}>Delete</button>
      </div>
    </div>
  );

  return (
    <>
      <PageHead title="Categories" subtitle="Create unlimited categories and subcategories"><button className="btn btn-primary btn-sm" onClick={() => setForm({})}>+ Add category</button></PageHead>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && <div className="card no-pad">{top.map((c) => (<div key={c.id}><Row c={c} />{all.filter((s) => s.parent_id === c.id).map((s) => <Row key={s.id} c={s} sub />)}</div>))}</div>}
      {form && <CategoryForm initial={form} parents={top} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
    </>
  );
}
