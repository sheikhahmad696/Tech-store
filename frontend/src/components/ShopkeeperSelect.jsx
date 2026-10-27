import { useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Field, Modal, SearchBox, useFetch, useToast } from '../ui';
import { useDebounce } from '../utils';

const EMPTY = { name: '', shop_name: '', mobile: '', whatsapp: '', address: '', city: '', area: '', email: '', tax_info: '', notes: '' };

export function ShopkeeperForm({ initial, onSaved, onClose, canDeactivate }) {
  const toast = useToast();
  const [f, setF] = useState({ ...EMPTY, ...(initial || {}) });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save() {
    setErr(''); setBusy(true);
    try {
      const body = { ...f, ...(canDeactivate ? { active: f.active !== false } : {}) };
      const r = initial?.id ? await api.put(`/shopkeepers/${initial.id}`, body) : await api.post('/shopkeepers', body);
      toast.success(initial?.id ? 'Shopkeeper updated' : 'Shopkeeper added');
      onSaved(r.shopkeeper);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <Modal title={initial?.id ? 'Edit shopkeeper' : 'Add shopkeeper'} onClose={onClose} wide
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving...' : 'Save'}</button></>}>
      {err && <div className="alert error">{err}</div>}
      <div className="form-grid">
        <Field label="Shopkeeper name"><input value={f.name} onChange={set('name')} placeholder="Ali Khan" /></Field>
        <Field label="Shop name"><input value={f.shop_name} onChange={set('shop_name')} placeholder="ABC Mobile Center" /></Field>
        <Field label="Mobile number"><input type="tel" inputMode="tel" value={f.mobile} onChange={set('mobile')} placeholder="03XX-XXXXXXX" /></Field>
        <Field label="WhatsApp number" hint="Invoices are sent here. Leave blank to use the mobile number"><input type="tel" inputMode="tel" value={f.whatsapp} onChange={set('whatsapp')} /></Field>
        <Field label="City"><input value={f.city} onChange={set('city')} placeholder="Bahawalpur" /></Field>
        <Field label="Area"><input value={f.area} onChange={set('area')} /></Field>
        <Field label="Address" full><input value={f.address} onChange={set('address')} /></Field>
        <Field label="Email"><input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Tax / business info"><input value={f.tax_info} onChange={set('tax_info')} placeholder="NTN / CNIC (optional)" /></Field>
        <Field label="Notes" full><textarea rows={2} value={f.notes} onChange={set('notes')} /></Field>
        {canDeactivate && initial?.id && (
          <label className="check full"><input type="checkbox" checked={f.active !== false} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Active</label>
        )}
      </div>
    </Modal>
  );
}

/** Pick an existing shopkeeper (search) or add a new one */
export default function ShopkeeperSelect({ value, onChange }) {
  const { can } = useAuth();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const dq = useDebounce(q, 250);
  const [adding, setAdding] = useState(false);
  const list = useFetch(() => (open ? api.get('/shopkeepers', { q: dq, pageSize: 30 }) : Promise.resolve(null)), [open, dq]);

  const pick = (s) => { onChange(s); setOpen(false); setQ(''); };
  return (
    <>
      {value ? (
        <div className="picked">
          <div><strong>{value.shop_name || value.name}</strong><div className="muted-text">{value.name} · {value.mobile}{value.city ? ` · ${value.city}` : ''}</div></div>
          <button className="btn btn-sm btn-ghost" onClick={() => setOpen(true)}>Change</button>
        </div>
      ) : (
        <button className="btn btn-ghost btn-block" onClick={() => setOpen(true)}>Select shopkeeper</button>
      )}
      {open && (
        <Modal title="Select shopkeeper" onClose={() => setOpen(false)}
          footer={can('add_shopkeepers') && <button className="btn btn-primary" onClick={() => setAdding(true)}>+ Add new shopkeeper</button>}>
          <SearchBox value={q} onChange={setQ} placeholder="Search by shop, name, phone or city" />
          <div className="pick-list">
            {list.loading && <div className="muted-text pad">Searching...</div>}
            {list.data?.items.map((s) => (
              <button key={s.id} className="pick-item" onClick={() => pick(s)}>
                <strong>{s.shop_name || s.name}</strong>
                <span className="muted-text">{s.name} · {s.mobile}{s.city ? ` · ${s.city}` : ''}</span>
              </button>
            ))}
            {list.data && !list.data.items.length && <div className="muted-text pad">No shopkeeper found.{can('add_shopkeepers') ? ' Add a new one below.' : ''}</div>}
          </div>
        </Modal>
      )}
      {adding && <ShopkeeperForm onClose={() => setAdding(false)} onSaved={(s) => { setAdding(false); pick(s); }} />}
    </>
  );
}
