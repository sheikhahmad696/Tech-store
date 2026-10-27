import { useState } from 'react';
import { api } from '../api';
import { ErrorBox, Loading, PageHead, Segmented, useFetch } from '../ui';
import { daysAgo, money, monthStart, plain, todayStr } from '../utils';

const Table = ({ cols, rows, foot }) => (
  <div className="table-wrap"><table className="table">
    <thead><tr>{cols.map((c) => <th key={c.k} className={c.num ? 'num' : ''}>{c.label}</th>)}</tr></thead>
    <tbody>
      {rows.length === 0 && <tr><td colSpan={cols.length} className="muted-text center">No data for this period</td></tr>}
      {rows.map((r, i) => <tr key={i}>{cols.map((c) => <td key={c.k} className={c.num ? 'num' : ''}>{c.fmt ? c.fmt(r[c.k], r) : r[c.k]}</td>)}</tr>)}
    </tbody>
    {foot && <tfoot><tr>{cols.map((c) => <td key={c.k} className={c.num ? 'num' : ''}><strong>{foot[c.k] !== undefined ? (c.fmt ? c.fmt(foot[c.k], foot) : foot[c.k]) : ''}</strong></td>)}</tr></tfoot>}
  </table></div>
);
const m = (v) => plain(v);

const PRODUCT_COLS = [{ k: 'name', label: 'Product', fmt: (v, r) => <>{v}<div className="pmeta">{r.sku}</div></> }, { k: 'category_name', label: 'Category' }, { k: 'qty_sold', label: 'Sold', num: true }, { k: 'revenue', label: 'Revenue', num: true, fmt: m }, { k: 'stock_qty', label: 'Stock', num: true }];

export default function Reports() {
  const [tab, setTab] = useState('sales');
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(todayStr());
  const [group, setGroup] = useState('day');
  const [ptab, setPtab] = useState('best_selling');
  const q = { from, to, group };
  const { data, loading, error, reload } = useFetch(() => api.get(`/reports/${tab}`, q), [tab, from, to, group]);
  const preset = (a, b) => { setFrom(a); setTo(b); };

  return (
    <>
      <PageHead title="Reports" subtitle="Sales, products, team and shopkeepers">
        <button className="btn btn-ghost btn-sm" onClick={() => api.download('/export/report', { name: tab, ...q }, `report-${tab}.xlsx`)}>Export Excel</button>
        <button className="btn btn-ghost btn-sm" onClick={() => api.download('/export/report', { name: tab, ...q, format: 'csv' }, `report-${tab}.csv`)}>CSV</button>
      </PageHead>
      <Segmented value={tab} onChange={setTab} options={[{ value: 'sales', label: 'Sales' }, { value: 'products', label: 'Products' }, { value: 'users', label: 'Team' }, { value: 'shopkeepers', label: 'Shopkeepers' }]} />
      <div className="card filters">
        <label className="field"><span className="field-label">From</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field"><span className="field-label">To</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        {tab === 'sales' && <label className="field"><span className="field-label">Group by</span><select value={group} onChange={(e) => setGroup(e.target.value)}><option value="day">Daily</option><option value="week">Weekly</option><option value="month">Monthly</option></select></label>}
        <div className="field"><span className="field-label">Quick range</span><div className="btn-row">
          <button className="btn btn-sm btn-ghost" onClick={() => preset(todayStr(), todayStr())}>Today</button>
          <button className="btn btn-sm btn-ghost" onClick={() => preset(daysAgo(6), todayStr())}>7 days</button>
          <button className="btn btn-sm btn-ghost" onClick={() => preset(monthStart(), todayStr())}>This month</button>
          <button className="btn btn-sm btn-ghost" onClick={() => preset('', '')}>All time</button>
        </div></div>
      </div>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && tab === 'sales' && (
        <>
          <div className="stat-grid small">
            <div className="stat"><span className="stat-label">Orders</span><strong>{data.totals.orders}</strong></div>
            <div className="stat accent"><span className="stat-label">Total sales</span><strong>{money(data.totals.total)}</strong></div>
            <div className="stat"><span className="stat-label">Discounts given</span><strong>{money(data.totals.discount)}</strong></div>
            <div className="stat"><span className="stat-label">Received</span><strong>{money(data.totals.paid)}</strong></div>
          </div>
          <Table rows={data.rows} foot={{ period: 'Total', ...data.totals }} cols={[{ k: 'period', label: 'Period' }, { k: 'orders', label: 'Orders', num: true }, { k: 'subtotal', label: 'Subtotal', num: true, fmt: m }, { k: 'discount', label: 'Discount', num: true, fmt: m }, { k: 'total', label: 'Total', num: true, fmt: m }]} />
        </>
      )}
      {data && tab === 'products' && (
        <>
          <Segmented value={ptab} onChange={setPtab} options={[{ value: 'best_selling', label: 'Best selling' }, { value: 'slow_moving', label: 'Slow moving' }, { value: 'low_stock', label: `Low stock (${data.low_stock.length})` }, { value: 'out_of_stock', label: `No stock (${data.out_of_stock.length})` }]} />
          <Table rows={data[ptab]} cols={PRODUCT_COLS} />
        </>
      )}
      {data && tab === 'users' && <Table rows={data.rows} cols={[{ k: 'user_name', label: 'Team member' }, { k: 'orders', label: 'Orders', num: true }, { k: 'sales', label: 'Sales', num: true, fmt: m }, { k: 'discount', label: 'Discount given', num: true, fmt: m }]} />}
      {data && tab === 'shopkeepers' && <Table rows={data.rows} cols={[{ k: 'shop_name', label: 'Shop', fmt: (v, r) => <>{v || r.shopkeeper_name}<div className="pmeta">{r.shopkeeper_name}</div></> }, { k: 'orders', label: 'Orders', num: true }, { k: 'purchases', label: 'Purchases', num: true, fmt: m }, { k: 'paid', label: 'Paid', num: true, fmt: m }, { k: 'outstanding', label: 'Outstanding', num: true, fmt: (v) => <span className={v > 0 ? 'text-red' : ''}>{plain(v)}</span> }, { k: 'last_order', label: 'Last order' }]} />}
    </>
  );
}
