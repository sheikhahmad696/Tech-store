import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './auth';
import { cartTotals } from './utils';

const Ctx = createContext(null);
export const useCart = () => useContext(Ctx);

const SNAPSHOT = ['id', 'name', 'sku', 'selling_price', 'discount_type', 'discount_value', 'tiers', 'stock_qty', 'image_urls', 'category_name', 'brand', 'active'];
const snap = (p) => Object.fromEntries(SNAPSHOT.map((k) => [k, p[k]]));
const blank = {
  items: [],
  shopkeeper: null,
  notes: '',
  customer: { name: '', phone: '', email: '', address: '', city: '', payment_method: 'Cash on Delivery' },
};

export function CartProvider({ children }) {
  const { user, info } = useAuth();
  const key = user ? `ts_cart_${user.id}` : 'ts_cart_guest';
  const [state, setState] = useState(blank);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(key);
      if (stored) {
        setState({ ...blank, ...JSON.parse(stored) });
      } else {
        setState(blank);
      }
    } catch {
      setState(blank);
    }
  }, [key]);

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {}
  }, [key, state]);

  const add = useCallback((product, qty = 1) => setState((s) => {
    const i = s.items.findIndex((x) => x.product.id === product.id);
    const items = [...s.items];
    if (i >= 0) items[i] = { product: snap(product), qty: items[i].qty + qty };
    else items.push({ product: snap(product), qty });
    return { ...s, items };
  }), []);
  const setQty = useCallback((id, qty) => setState((s) => ({ ...s, items: s.items.map((x) => (x.product.id === id ? { ...x, qty: Math.max(1, Math.floor(qty) || 1) } : x)) })), []);
  const remove = useCallback((id) => setState((s) => ({ ...s, items: s.items.filter((x) => x.product.id !== id) })), []);
  const refreshProducts = useCallback((products) => setState((s) => ({ ...s, items: s.items.filter((x) => products[x.product.id] !== null).map((x) => (products[x.product.id] ? { ...x, product: snap(products[x.product.id]) } : x)) })), []);
  const setShopkeeper = useCallback((shopkeeper) => setState((s) => ({ ...s, shopkeeper })), []);
  const setNotes = useCallback((notes) => setState((s) => ({ ...s, notes })), []);
  const setCustomer = useCallback((patch) => setState((s) => ({ ...s, customer: { ...(s.customer || {}), ...patch } })), []);
  const clear = useCallback(() => setState(blank), []);

  const totals = useMemo(() => cartTotals(state.items, info?.tax_percent || 0), [state.items, info]);
  const qtyOf = useCallback((id) => state.items.find((x) => x.product.id === id)?.qty || 0, [state.items]);

  return (
    <Ctx.Provider value={{ ...state, totals, count: state.items.length, add, setQty, remove, clear, setShopkeeper, setNotes, setCustomer, refreshProducts, qtyOf }}>
      {children}
    </Ctx.Provider>
  );
}
