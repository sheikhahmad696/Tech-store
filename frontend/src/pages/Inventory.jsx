import { useEffect, useState } from 'react';
import { api } from '../api';
import { Badge, ErrorBox, Field, Loading, Modal, PageHead, Pagination, SearchBox, Segmented, useFetch, useToast } from '../ui';
import { fmtDateTime, useDebounce } from '../utils';

function AdjustModal({ row, onClose, onSaved }) {
  const toast = useToast();
  const [type, setType] = useState('IN');
  const [qty, setQty] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  async function save() {
    setErr('');
    try { await api.post('/inventory/adjust', { product_id: row.id, type, qty, note }); toast.success('Stock updated'); onSaved(); } catch (e) { setErr(e.message); }
  }
  return (
    <Modal title={`Stock: ${row.name}`} onClose={onClose} small footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save}>Save</button></>}>
      <p className="muted-text">Currently {row.available} in stock.</p>
      {err && <div className="alert error">{err}</div>}
      <div className="form-stack">
        <Segmented value={type} onChange={setType} options={[{ value: 'IN', label: 'Stock in' }, { value: 'OUT', label: 'Stock out' }, { value: 'SET', label: 'Set count' }]} />
        <Field label={type === 'SET' ? 'New stock count' : 'Quantity'}><input autoFocus type="number" inputMode="numeric" min="0" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
        <Field label="Note"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Supplier delivery, damaged, recount..." /></Field>
      </div>
    </Modal>
  );
}

export default function Inventory() {
  const [tab, setTab] = useState('stock');
  const [q, setQ] = useState('');
  const dq = useDebounce(q);
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const [adj, setAdj] = useState(null);
  useEffect(() => setPage(1), [dq, filter, tab]);
  const stock = useFetch(() => (tab === 'stock' ? api.get('/inventory', { q: dq, filter, page, pageSize: 50 }) : Promise.resolve(null)), [tab, dq, filter, page]);
  const moves = useFetch(() => (tab === 'history' ? api.get('/inventory/movements', { q: dq, page, pageSize: 50 }) : Promise.resolve(null)), [tab, dq, page]);
  const tone = { ok: 'green', low: 'amber', out: 'red' };

  return (
    <>
      <PageHead title="Inventory" subtitle="Current stock, sold quantity and stock history">
        <button className="btn btn-ghost btn-sm" onClick={() => api.download('/export/inventory', {}, 'inventory.xlsx')}>Export Excel</button>
      </PageHead>
      <Segmented value={tab} onChange={setTab} options={[{ value: 'stock', label: 'Stock levels' }, { value: 'history', label: 'Stock history' }]} />
      <div className="toolbar"><SearchBox value={q} onChange={setQ} placeholder="Search product or code" /></div>

      {tab === 'stock' && (
        <>
          {stock.data && (
            <div className="chips">
              <button className={`chip${!filter ? ' on' : ''}`} onClick={() => setFilter('')}>All ({stock.data.counts.all})</button>
              <button className={`chip${filter === 'low' ? ' on' : ''}`} onClick={() => setFilter('low')}>Low stock ({stock.data.counts.low})</button>
              <button className={`chip${filter === 'out' ? ' on' : ''}`} onClick={() => setFilter('out')}>Out of stock ({stock.data.counts.out})</button>
            </div>
          )}
          {stock.error && <ErrorBox message={stock.error} onRetry={stock.reload} />}
          {stock.loading && !stock.data && <Loading />}
          {stock.data && (
            <>
              <div className="table-wrap"><table className="table">
                <thead><tr><th>Product</th><th className="num">Total in</th><th className="num">Sold</th><th className="num">Available</th><th className="num">Min</th><th>Status</th><th /></tr></thead>
                <tbody>{stock.data.items.map((r) => (
                  <tr key={r.id}><td><strong>{r.name}</strong><div className="pmeta">{r.sku} · {r.category_name}</div></td><td className="num">{r.total_in}</td><td className="num">{r.sold}</td><td className="num"><strong>{r.available}</strong></td><td className="num">{r.min_stock}</td>
                    <td><Badge tone={tone[r.status]}>{r.status === 'ok' ? 'In stock' : r.status === 'low' ? 'Low' : 'Out'}</Badge></td>
                    <td><button className="btn btn-sm btn-ghost" onClick={() => setAdj(r)}>Adjust</button></td></tr>))}</tbody>
              </table></div>
              <Pagination page={stock.data.page} pageSize={stock.data.pageSize} total={stock.data.total} onChange={setPage} />
            </>
          )}
        </>
      )}
      {tab === 'history' && (
        <>
          {moves.error && <ErrorBox message={moves.error} onRetry={moves.reload} />}
          {moves.loading && !moves.data && <Loading />}
          {moves.data && (
            <>
              <div className="table-wrap"><table className="table">
                <thead><tr><th>Date</th><th>Product</th><th>Type</th><th className="num">Qty</th><th className="num">Balance</th><th>Reference / note</th><th>By</th></tr></thead>
                <tbody>{moves.data.items.map((m) => <tr key={m.id}><td>{fmtDateTime(m.created_at)}</td><td>{m.product_name}<div className="pmeta">{m.sku}</div></td><td>{m.type}</td><td className={`num ${m.qty < 0 ? 'text-red' : 'text-green'}`}>{m.qty > 0 ? '+' : ''}{m.qty}</td><td className="num">{m.balance_after}</td><td>{m.reference || m.note || '-'}</td><td>{m.user_name}</td></tr>)}</tbody>
              </table></div>
              <Pagination page={moves.data.page} pageSize={moves.data.pageSize} total={moves.data.total} onChange={setPage} />
            </>
          )}
        </>
      )}
      {adj && <AdjustModal row={adj} onClose={() => setAdj(null)} onSaved={() => { setAdj(null); stock.reload(); }} />}
    </>
  );
}
