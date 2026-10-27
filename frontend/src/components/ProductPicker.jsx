import { useState } from 'react';
import { api } from '../api';
import { SearchBox, useFetch } from '../ui';
import { money, useDebounce } from '../utils';

/** Search box + result list; calls onPick(product) */
export default function ProductPicker({ onPick, placeholder = 'Search product to add' }) {
  const [q, setQ] = useState('');
  const dq = useDebounce(q, 250);
  const res = useFetch(() => (dq ? api.get('/products', { q: dq, pageSize: 8, active: 'true' }) : Promise.resolve(null)), [dq]);
  return (
    <div className="picker">
      <SearchBox value={q} onChange={setQ} placeholder={placeholder} />
      {res.data && (
        <div className="pick-list">
          {res.data.items.map((p) => (
            <button key={p.id} className="pick-item" onClick={() => { onPick(p); setQ(''); }}>
              <strong>{p.name}</strong><span className="muted-text">{p.sku} · {money(p.final_price)} · stock {p.stock_qty}</span>
            </button>
          ))}
          {!res.data.items.length && <div className="muted-text pad">No match</div>}
        </div>
      )}
    </div>
  );
}
