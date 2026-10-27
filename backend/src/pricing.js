const { round2, num } = require('./util');

/**
 * Quantity tiers are stored in one Excel cell, human readable:
 *   "1-9:1000 | 10-49:900 | 50+:800"
 */
function parseTiers(str) {
  if (!str) return [];
  const out = [];
  for (const part of String(str).replace(/[\u2013\u2014]/g, '-').split(/[|;\n]+/)) {
    const m = part.trim().match(/^(\d+)\s*(?:-\s*(\d+)|(\+))?\s*[:=]\s*(\d+(?:\.\d+)?)$/);
    if (m) out.push({ min: +m[1], max: m[2] ? +m[2] : null, price: +m[4] });
  }
  return out.sort((a, b) => a.min - b.min);
}

function serializeTiers(tiers) {
  return (tiers || [])
    .filter((t) => num(t.min) > 0 && num(t.price) >= 0)
    .sort((a, b) => a.min - b.min)
    .map((t) => `${num(t.min)}${t.max ? '-' + num(t.max) : '+'}:${num(t.price)}`)
    .join(' | ');
}

/** Per-unit price/discount for a given quantity. discount types: none | percent | fixed | quantity */
function unitPricing(p, qty) {
  const price = num(p.selling_price);
  let disc = 0;
  switch (p.discount_type) {
    case 'percent': disc = (price * num(p.discount_value)) / 100; break;
    case 'fixed': disc = num(p.discount_value); break;
    case 'quantity': {
      const t = parseTiers(p.quantity_tiers).find((t) => qty >= t.min && (t.max == null || qty <= t.max));
      if (t) disc = Math.max(0, price - t.price);
      break;
    }
    default: break;
  }
  disc = Math.min(Math.max(disc, 0), price);
  return { unit_price: round2(price), unit_discount: round2(disc), unit_final: round2(price - disc), raw_discount: disc };
}

/** Line values for an order item */
function linePricing(p, qty) {
  const u = unitPricing(p, qty);
  const discount = round2(u.raw_discount * qty);
  return { unit_price: u.unit_price, discount, line_total: round2(u.unit_price * qty - discount) };
}

/** Price shown on the product itself (qty = 1) */
const computeFinalPrice = (p) => unitPricing(p, 1).unit_final;

module.exports = { parseTiers, serializeTiers, unitPricing, linePricing, computeFinalPrice };
