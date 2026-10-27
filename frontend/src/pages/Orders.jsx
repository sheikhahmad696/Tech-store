import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../auth';
import ProductPicker from '../components/ProductPicker';
import { Empty, ErrorBox, Field, Loading, Modal, PageHead, Pagination, SearchBox, StatusBadge, QtyStepper, useConfirm, useFetch, useToast } from '../ui';
import { WA_LINK, fmtDateTime, money, plain, useDebounce, todayStr } from '../utils';

const STATUSES = ['Draft', 'Pending', 'Confirmed', 'Processing', 'Dispatched', 'Delivered', 'Cancelled'];
const PAY = ['Unpaid', 'Partial', 'Paid'];

export function OrdersList() {
  const { isAdmin } = useAuth();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const dq = useDebounce(q);
  const [f, setF] = useState({ status: '', payment_status: '', from: '', to: '', user_id: '' });
  const [page, setPage] = useState(1);
  const [show, setShow] = useState(false);
  const users = useFetch(() => (isAdmin ? api.get('/users') : Promise.resolve(null)), [isAdmin]);
  useEffect(() => setPage(1), [dq, f.status, f.payment_status, f.from, f.to, f.user_id]);
  const list = useFetch(() => api.get('/orders', { q: dq, ...f, page, pageSize: 20 }), [dq, f.status, f.payment_status, f.from, f.to, f.user_id, page]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <>
      <PageHead title={isAdmin ? 'Orders' : 'My orders'} subtitle="Tap an order to see its invoice and status">
        {isAdmin && <button className="btn btn-ghost btn-sm" onClick={() => api.download('/export/orders', { from: f.from, to: f.to }, 'orders.xlsx')}>Export Excel</button>}
      </PageHead>
      <div className="toolbar">
        <SearchBox value={q} onChange={setQ} placeholder="Search order no, shop or name" />
        <button className="btn btn-ghost" onClick={() => setShow(!show)}>Filters</button>
      </div>
      <div className="chips">
        <button className={`chip${!f.status ? ' on' : ''}`} onClick={() => setF({ ...f, status: '' })}>All</button>
        {STATUSES.map((s) => <button key={s} className={`chip${f.status === s ? ' on' : ''}`} onClick={() => setF({ ...f, status: s })}>{s}</button>)}
      </div>
      {show && (
        <div className="card filters">
          <label className="field"><span className="field-label">Payment</span><select value={f.payment_status} onChange={set('payment_status')}><option value="">Any</option>{PAY.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="field"><span className="field-label">From</span><input type="date" value={f.from} onChange={set('from')} /></label>
          <label className="field"><span className="field-label">To</span><input type="date" value={f.to} onChange={set('to')} /></label>
          {isAdmin && <label className="field"><span className="field-label">Team member</span><select value={f.user_id} onChange={set('user_id')}><option value="">Everyone</option>{users.data?.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>}
        </div>
      )}
      {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
      {list.loading && !list.data && <Loading />}
      {list.data && (list.data.items.length === 0 ? <Empty icon="🧾" title="No orders found">Orders you create will show up here.</Empty> : (
        <>
          <div className="order-cards">
            {list.data.items.map((o) => (
              <button key={o.id} className="order-card" onClick={() => nav(`/orders/${o.id}`)}>
                <div className="oc-top"><strong>{o.order_no}</strong><StatusBadge value={o.status} /></div>
                <div className="oc-shop">{o.shop_name || o.shopkeeper_name}</div>
                <div className="oc-meta">{fmtDateTime(o.created_at)}{isAdmin ? ` · ${o.user_name}` : ''} · {o.item_qty} items</div>
                <div className="oc-bot"><strong>{money(o.grand_total)}</strong><StatusBadge value={o.payment_status} /></div>
              </button>
            ))}
          </div>
          <div className="table-wrap desktop-only">
            <table className="table hover">
              <thead><tr><th>Order</th><th>Date</th><th>Shop</th>{isAdmin && <th>Team member</th>}<th className="num">Items</th><th className="num">Total</th><th>Status</th><th>Payment</th></tr></thead>
              <tbody>{list.data.items.map((o) => (
                <tr key={o.id} onClick={() => nav(`/orders/${o.id}`)}>
                  <td><strong>{o.order_no}</strong></td><td>{fmtDateTime(o.created_at)}</td><td>{o.shop_name || o.shopkeeper_name}</td>{isAdmin && <td>{o.user_name}</td>}
                  <td className="num">{o.item_qty}</td><td className="num">{money(o.grand_total)}</td><td><StatusBadge value={o.status} /></td><td><StatusBadge value={o.payment_status} /></td>
                </tr>))}</tbody>
            </table>
          </div>
          <Pagination page={list.data.page} pageSize={list.data.pageSize} total={list.data.total} onChange={setPage} />
        </>
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------

function WhatsAppDialog({ order, onClose, onDone }) {
  const toast = useToast();
  const [state, setState] = useState({ busy: true, result: null, error: '' });
  useEffect(() => {
    api.post(`/orders/${order.id}/whatsapp`)
      .then((r) => { setState({ busy: false, result: r, error: '' }); if (r.sent) { toast.success('Invoice sent on WhatsApp'); onDone(); } })
      .catch((e) => setState({ busy: false, result: e.data?.link ? e.data : null, error: e.message }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const { busy, result, error } = state;
  return (
    <Modal title="Send on WhatsApp" onClose={onClose} small footer={<button className="btn btn-ghost" onClick={onClose}>Close</button>}>
      {busy && <Loading text="Preparing invoice..." />}
      {error && <div className="alert error">{error}</div>}
      {result?.sent && <div className="alert success">The invoice PDF was sent to +{result.phone}.</div>}
      {result && !result.sent && (
        <>
          {!error && <div className="alert info">{result.reason}</div>}
          <p className="muted-text">Message:</p>
          <pre className="msg-preview">{result.message}</pre>
          <div className="btn-row">
            <a className="btn btn-primary" href={result.link} target="_blank" rel="noreferrer">Open WhatsApp</a>
            <button className="btn btn-ghost" onClick={() => api.download(`/orders/${order.id}/invoice.pdf`, { download: 1 }, `${order.invoice?.invoice_no || order.order_no}.pdf`)}>Download PDF</button>
          </div>
          <p className="muted-text">In WhatsApp, attach the downloaded PDF before sending.</p>
        </>
      )}
    </Modal>
  );
}

function EditOrder({ order, onClose, onSaved }) {
  const toast = useToast();
  const [items, setItems] = useState(order.items.map((i) => ({ product_id: i.product_id, name: i.name, sku: i.sku, qty: i.qty })));
  const [f, setF] = useState({ status: order.status, notes: order.notes, paid_amount: order.paid_amount, payment_status: order.payment_status });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const itemsChanged = JSON.stringify(items.map((i) => [i.product_id, i.qty])) !== JSON.stringify(order.items.map((i) => [i.product_id, i.qty]));
  const addProduct = (p) => setItems((l) => (l.some((i) => i.product_id === p.id) ? l.map((i) => (i.product_id === p.id ? { ...i, qty: i.qty + 1 } : i)) : [...l, { product_id: p.id, name: p.name, sku: p.sku, qty: 1 }]));

  async function save() {
    setErr(''); setBusy(true);
    try {
      const body = { status: f.status, notes: f.notes };
      if (itemsChanged) body.items = items.map((i) => ({ product_id: i.product_id, qty: i.qty }));
      if (Number(f.paid_amount) !== order.paid_amount) body.paid_amount = Number(f.paid_amount);
      else if (f.payment_status !== order.payment_status) body.payment_status = f.payment_status;
      const r = await api.put(`/orders/${order.id}`, body);
      toast.success('Order updated'); onSaved(r.order);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <Modal title={`Edit ${order.order_no}`} onClose={onClose} wide
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save} disabled={busy || !items.length}>{busy ? 'Saving...' : 'Save changes'}</button></>}>
      {err && <div className="alert error">{err}</div>}
      <div className="form-grid">
        <Field label="Status"><select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Payment status"><select value={f.payment_status} onChange={(e) => setF({ ...f, payment_status: e.target.value })}>{PAY.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Amount paid (Rs.)" hint="Partial payments: enter the amount received"><input type="number" inputMode="decimal" min="0" value={f.paid_amount} onChange={(e) => setF({ ...f, paid_amount: e.target.value })} /></Field>
        <Field label="Notes" full><textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      </div>
      <h4>Items</h4>
      {order.status === 'Cancelled' && f.status === 'Cancelled' && <div className="alert info">Cancelled orders cannot be changed. Choose another status to reopen it first.</div>}
      {items.map((i) => (
        <div key={i.product_id} className="edit-line">
          <div><strong>{i.name}</strong><div className="pmeta">{i.sku}</div></div>
          <QtyStepper value={i.qty} onChange={(q) => setItems((l) => l.map((x) => (x.product_id === i.product_id ? { ...x, qty: q } : x)))} />
          <button className="link-btn danger" onClick={() => setItems((l) => l.filter((x) => x.product_id !== i.product_id))}>Remove</button>
        </div>
      ))}
      <ProductPicker onPick={addProduct} placeholder="Search a product to add" />
      <p className="muted-text">Prices and discounts are recalculated when you save. Stock is adjusted automatically.</p>
    </Modal>
  );
}

export function OrderDetail() {
  const { id } = useParams();
  const { isAdmin, can } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const nav = useNavigate();
  const loc = useLocation();
  const { data, loading, error, reload } = useFetch(() => api.get(`/orders/${id}`), [id]);
  const [edit, setEdit] = useState(false);
  const [wa, setWa] = useState(false);
  const [busy, setBusy] = useState(false);
  const o = data?.order;

  const run = async (fn, ok) => { setBusy(true); try { await fn(); if (ok) toast.success(ok); reload(); } catch (e) { toast.error(e.message); } finally { setBusy(false); } };

  if (loading && !o) return <Loading />;
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!o) return null;
  const isDraft = o.status === 'Draft';

  return (
    <>
      <PageHead title={o.order_no} subtitle={fmtDateTime(o.created_at)}>
        <Link to="/orders" className="btn btn-ghost btn-sm">← Orders</Link>
        {isAdmin && <button className="btn btn-primary btn-sm" onClick={() => setEdit(true)}>Edit order</button>}
      </PageHead>

      {loc.state?.justCreated && !isDraft && (
        <div className="alert success">
          <strong>Order placed.</strong> Your invoice is ready - send it to the shopkeeper on WhatsApp.
          {can('send_whatsapp') && <button className="btn btn-sm btn-primary" style={{ marginLeft: 10 }} onClick={() => setWa(true)}>Send on WhatsApp</button>}
        </div>
      )}

      <div className="grid-2">
        <div className="card">
          <div className="row-between"><h3>Order</h3><StatusBadge value={o.status} /></div>
          <dl className="dl">
            <dt>Team member</dt><dd>{o.user_name}</dd>
            <dt>Payment</dt><dd><StatusBadge value={o.payment_status} />{o.paid_amount > 0 && <span className="muted-text"> {money(o.paid_amount)} paid</span>}</dd>
            {o.notes && <><dt>Notes</dt><dd>{o.notes}</dd></>}
            <dt>Invoice</dt><dd>{o.invoice ? o.invoice.invoice_no : <span className="muted-text">Not generated</span>}</dd>
            {o.invoice?.whatsapp_status && <><dt>WhatsApp</dt><dd>{o.invoice.whatsapp_status === 'sent' ? `Sent ${fmtDateTime(o.invoice.whatsapp_sent_at)}` : 'Failed'}</dd></>}
          </dl>
        </div>
        <ShopCard id={o.shopkeeper_id} fallback={o} />
      </div>

      <div className="card no-pad">
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Product</th><th className="num">Qty</th><th className="num">Unit price</th><th className="num">Discount</th><th className="num">Total</th></tr></thead>
            <tbody>{o.items.map((i) => (
              <tr key={i.id}><td>{i.name}<div className="pmeta">{i.sku}{i.category ? ` · ${i.category}` : ''}</div></td><td className="num">{i.qty}</td><td className="num">{plain(i.unit_price)}</td><td className="num">{i.discount ? plain(i.discount) : '-'}</td><td className="num">{plain(i.line_total)}</td></tr>))}
            </tbody>
          </table>
        </div>
        <div className="totals">
          <div className="sum-row"><span>Subtotal</span><span>{money(o.subtotal)}</span></div>
          <div className="sum-row"><span>Total discount</span><span>- {money(o.total_discount)}</span></div>
          {o.tax_amount > 0 && <div className="sum-row"><span>Tax ({o.tax_percent}%)</span><span>{money(o.tax_amount)}</span></div>}
          <div className="sum-row total"><span>Grand total</span><span>{money(o.grand_total)}</span></div>
          {o.paid_amount > 0 && o.paid_amount < o.grand_total && <div className="sum-row text-red"><span>Balance due</span><span>{money(o.grand_total - o.paid_amount)}</span></div>}
        </div>
      </div>

      <div className="action-bar">
        {isDraft ? (
          <>
            {can('create_orders') && <button className="btn btn-primary" disabled={busy} onClick={() => run(() => api.post(`/orders/${o.id}/submit`), 'Order submitted')}>Submit order</button>}
            <button className="btn btn-danger" disabled={busy} onClick={async () => { if (await confirm({ title: 'Delete draft?', message: 'This draft will be removed.', danger: true, confirmText: 'Delete' })) { await api.del(`/orders/${o.id}`); toast.success('Draft deleted'); nav('/orders'); } }}>Delete draft</button>
          </>
        ) : (
          <>
            {can('generate_invoices') && <button className="btn btn-primary" disabled={busy} onClick={() => run(() => api.openPdf(`/orders/${o.id}/invoice.pdf`).then(reload))}>{o.invoice ? 'View invoice (PDF)' : 'Generate invoice'}</button>}
            {can('generate_invoices') && <button className="btn btn-ghost" disabled={busy} onClick={() => run(() => api.download(`/orders/${o.id}/invoice.pdf`, { download: 1 }, `${o.invoice?.invoice_no || o.order_no}.pdf`))}>Download PDF</button>}
            {can('send_whatsapp') && <button className="btn btn-wa" disabled={busy} onClick={() => setWa(true)}>Send on WhatsApp</button>}
          </>
        )}
      </div>

      {edit && <EditOrder order={o} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); reload(); }} />}
      {wa && <WhatsAppDialog order={o} onClose={() => { setWa(false); reload(); }} onDone={reload} />}
    </>
  );
}

function ShopCard({ id, fallback }) {
  const { data } = useFetch(() => api.get(`/shopkeepers/${id}`).catch(() => null), [id]);
  const s = data?.shopkeeper;
  return (
    <div className="card">
      <h3>Shopkeeper</h3>
      <dl className="dl">
        <dt>Shop</dt><dd>{fallback.shop_name || fallback.shopkeeper_name}</dd>
        <dt>Name</dt><dd>{fallback.shopkeeper_name}</dd>
        {s && <>
          <dt>Phone</dt><dd><a href={`tel:${s.mobile}`}>{s.mobile}</a></dd>
          <dt>WhatsApp</dt><dd><a href={WA_LINK(s.whatsapp || s.mobile, '')} target="_blank" rel="noreferrer">{s.whatsapp || s.mobile}</a></dd>
          <dt>Address</dt><dd>{[s.address, s.area, s.city].filter(Boolean).join(', ') || '-'}</dd>
        </>}
      </dl>
    </div>
  );
}
