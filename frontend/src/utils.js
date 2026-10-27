import { useEffect, useState } from 'react';

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
export const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
export const money = (n) => 'Rs. ' + (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
export const plain = (n) => (Number(n) || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

export const fmtDateTime = (iso) => (iso ? new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '-');
export const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { dateStyle: 'medium' }) : '-');
export const todayStr = () => new Date().toLocaleDateString('en-CA');
export const monthStart = () => todayStr().slice(0, 8) + '01';
export const daysAgo = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toLocaleDateString('en-CA'); };

export function useDebounce(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** Same rules as the server (backend/src/pricing.js) - the server always recalculates on save. */
export function unitPricing(p, qty) {
  const price = num(p.selling_price);
  let d = 0;
  if (p.discount_type === 'percent') d = (price * num(p.discount_value)) / 100;
  else if (p.discount_type === 'fixed') d = num(p.discount_value);
  else if (p.discount_type === 'quantity') {
    const t = (p.tiers || []).find((t) => qty >= t.min && (t.max == null || qty <= t.max));
    if (t) d = Math.max(0, price - t.price);
  }
  d = Math.min(Math.max(d, 0), price);
  return { unit_price: round2(price), unit_discount: d, unit_final: round2(price - d) };
}
export function lineTotals(p, qty) {
  const u = unitPricing(p, qty);
  const discount = round2(u.unit_discount * qty);
  return { ...u, discount, gross: round2(u.unit_price * qty), total: round2(u.unit_price * qty - discount) };
}
export function cartTotals(items, taxPct = 0) {
  const lines = items.map((i) => ({ ...i, ...lineTotals(i.product, i.qty) }));
  const subtotal = round2(lines.reduce((s, l) => s + l.gross, 0));
  const discount = round2(lines.reduce((s, l) => s + l.discount, 0));
  const tax = round2(((subtotal - discount) * num(taxPct)) / 100);
  return { lines, subtotal, discount, tax, total: round2(subtotal - discount + tax), qty: items.reduce((s, i) => s + i.qty, 0) };
}

export function discountLabel(p) {
  if (p.discount_type === 'percent') return `${num(p.discount_value)}% OFF`;
  if (p.discount_type === 'fixed') return `Rs. ${plain(p.discount_value)} OFF`;
  if (p.discount_type === 'quantity') return 'Bulk price';
  return '';
}

export const STATUS_TONE = {
  Draft: 'gray', Pending: 'amber', Confirmed: 'blue', Processing: 'indigo', Dispatched: 'cyan', Delivered: 'green', Cancelled: 'red',
  Unpaid: 'red', Partial: 'amber', Paid: 'green',
};

export const WA_LINK = (phone, text) => `https://wa.me/${String(phone || '').replace(/\D/g, '')}?text=${encodeURIComponent(text || '')}`;
