import { useState } from 'react';
import { api } from '../api';
import { PageHead, useConfirm, useToast } from '../ui';

const ITEMS = [
  ['orders', 'Orders', 'All orders with their line items (2 sheets)', true],
  ['products', 'Products', 'Catalog with prices, discounts and stock', false],
  ['shopkeepers', 'Shopkeepers', 'Customer list with contact details', false],
  ['sales', 'Sales', 'Every sold line item, ready for pivot tables', true],
  ['inventory', 'Inventory', 'Stock levels and full stock history (2 sheets)', false],
];

export default function DataExport() {
  const toast = useToast();
  const confirm = useConfirm();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState('');

  const go = async (type, format) => {
    setBusy(type + format);
    try { await api.download(`/export/${type}`, { from, to, format }, `${type}.${format === 'csv' ? 'csv' : 'xlsx'}`); } catch (e) { toast.error(e.message); } finally { setBusy(''); }
  };
  async function reload() {
    if (!(await confirm({ title: 'Reload from Excel?', message: 'Use this after editing the .xlsx files in backend/data by hand. Unsaved changes made in the app in the last second are written first.', confirmText: 'Reload' }))) return;
    try { await api.post('/system/reload'); toast.success('Data reloaded from the Excel files'); } catch (e) { toast.error(e.message); }
  }
  return (
    <>
      <PageHead title="Excel export" subtitle="Download your data as Excel or CSV" />
      <div className="card filters">
        <label className="field"><span className="field-label">From (orders & sales)</span><input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field"><span className="field-label">To</span><input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      <div className="sk-grid">
        {ITEMS.map(([k, title, desc]) => (
          <div key={k} className="card sk-card">
            <strong>{title}</strong><div className="muted-text">{desc}</div>
            <div className="btn-row">
              <button className="btn btn-sm btn-primary" disabled={!!busy} onClick={() => go(k, 'xlsx')}>{busy === k + 'xlsx' ? 'Preparing...' : 'Excel (.xlsx)'}</button>
              <button className="btn btn-sm btn-ghost" disabled={!!busy} onClick={() => go(k, 'csv')}>CSV</button>
            </div>
          </div>
        ))}
      </div>
      <p className="muted-text">Reports can be exported from the Reports page.</p>
      <div className="card">
        <h3>Database files</h3>
        <p className="muted-text">All app data lives in Excel files inside <code>backend/data</code>. You can open them, but close them in Excel before the app saves (Windows locks open files), and click below after editing them by hand.</p>
        <button className="btn btn-ghost" onClick={reload}>Reload data from Excel files</button>
      </div>
    </>
  );
}
