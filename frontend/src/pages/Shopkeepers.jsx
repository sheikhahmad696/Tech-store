import { useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { ShopkeeperForm } from '../components/ShopkeeperSelect';
import { Badge, Empty, ErrorBox, Loading, PageHead, Pagination, SearchBox, useConfirm, useFetch, useToast } from '../ui';
import { WA_LINK, useDebounce } from '../utils';

export default function Shopkeepers() {
  const { isAdmin, can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [q, setQ] = useState('');
  const dq = useDebounce(q);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState(null); // null | {} | shopkeeper
  useEffect(() => setPage(1), [dq]);
  const list = useFetch(() => api.get('/shopkeepers', { q: dq, page, pageSize: 25 }), [dq, page]);

  async function remove(s) {
    if (!(await confirm({ title: 'Delete shopkeeper?', message: `${s.shop_name || s.name} will be removed permanently. (Shopkeepers with orders cannot be deleted - deactivate them instead.)`, danger: true, confirmText: 'Delete' }))) return;
    try { await api.del(`/shopkeepers/${s.id}`); toast.success('Deleted'); list.reload(); } catch (e) { toast.error(e.message); }
  }

  return (
    <>
      <PageHead title="Shopkeepers" subtitle="Customers you place orders for">
        {isAdmin && <button className="btn btn-ghost btn-sm" onClick={() => api.download('/export/shopkeepers', {}, 'shopkeepers.xlsx')}>Export Excel</button>}
        {can('add_shopkeepers') && <button className="btn btn-primary btn-sm" onClick={() => setForm({})}>+ Add</button>}
      </PageHead>
      <div className="toolbar"><SearchBox value={q} onChange={setQ} placeholder="Search shop, name, phone, city" /></div>
      {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
      {list.loading && !list.data && <Loading />}
      {list.data && (list.data.items.length === 0 ? <Empty icon="🏪" title="No shopkeepers yet">Add your first shopkeeper to start taking orders.</Empty> : (
        <>
          <div className="sk-grid">
            {list.data.items.map((s) => (
              <div key={s.id} className="card sk-card">
                <div className="row-between"><strong>{s.shop_name || s.name}</strong>{!s.active && <Badge tone="gray">Inactive</Badge>}</div>
                <div className="muted-text">{s.code} · {s.name}</div>
                <div>{s.mobile}</div>
                <div className="muted-text">{[s.address, s.area, s.city].filter(Boolean).join(', ') || '-'}</div>
                <div className="btn-row">
                  <a className="btn btn-sm btn-ghost" href={`tel:${s.mobile}`}>Call</a>
                  <a className="btn btn-sm btn-ghost" href={WA_LINK(s.whatsapp || s.mobile, '')} target="_blank" rel="noreferrer">WhatsApp</a>
                  {can('edit_shopkeepers') && <button className="btn btn-sm btn-ghost" onClick={() => setForm(s)}>Edit</button>}
                  {isAdmin && <button className="btn btn-sm btn-ghost danger" onClick={() => remove(s)}>Delete</button>}
                </div>
              </div>
            ))}
          </div>
          <Pagination page={list.data.page} pageSize={list.data.pageSize} total={list.data.total} onChange={setPage} />
        </>
      ))}
      {form && <ShopkeeperForm initial={form.id ? form : null} canDeactivate={isAdmin} onClose={() => setForm(null)} onSaved={() => { setForm(null); list.reload(); }} />}
    </>
  );
}
