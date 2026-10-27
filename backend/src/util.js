const { TZ } = require('./config');

class HttpError extends Error {
  constructor(status, message, extra) { super(message); this.status = status; this.extra = extra; }
}
const bad = (m) => new HttpError(400, m);
const notFound = (m = 'Not found') => new HttpError(404, m);
const forbidden = (m = 'You do not have permission to do that') => new HttpError(403, m);

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const nowISO = () => new Date().toISOString();

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
/** YYYY-MM-DD in the shop's timezone */
const localDate = (d = new Date()) => dayFmt.format(new Date(d));
const localMonth = (d) => localDate(d).slice(0, 7);
function weekStart(dateStr) {
  const dt = new Date(dateStr + 'T00:00:00Z');
  const day = (dt.getUTCDay() + 6) % 7; // Monday = 0
  dt.setUTCDate(dt.getUTCDate() - day);
  return dt.toISOString().slice(0, 10);
}
function addDays(dateStr, n) {
  const dt = new Date(dateStr + 'T00:00:00Z');
  dt.setUTCDate(dt.getUTCDate() + n);
  return dt.toISOString().slice(0, 10);
}
const fmtDateTime = (iso) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
const fmtInvoiceDate = (iso) => {
  const p = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: '2-digit', month: 'short', year: 'numeric' }).formatToParts(new Date(iso));
  const g = (t) => p.find((x) => x.type === t).value;
  return `${g('day')}-${g('month')}-${g('year')}`;
};
const money = (n) => Math.round(Number(n) || 0).toLocaleString('en-US');

/** 03XX-XXXXXXX / +92 3XX ... -> 923XXXXXXXXX (digits only, international format) */
function normalizePhone(raw, countryCode = '92') {
  let d = String(raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = countryCode + d.slice(1);
  return d;
}

const escapeLike = (s) => String(s || '').toLowerCase();
const includesCI = (hay, needle) => escapeLike(hay).includes(escapeLike(needle));

function paginate(list, page, pageSize) {
  const size = Math.min(Math.max(num(pageSize, 25), 1), 500);
  const p = Math.max(num(page, 1), 1);
  return { items: list.slice((p - 1) * size, p * size), total: list.length, page: p, pageSize: size };
}

const safeFileName = (s) => String(s).replace(/[^a-zA-Z0-9._-]+/g, '_');

module.exports = {
  HttpError, bad, notFound, forbidden, asyncHandler, round2, num, nowISO,
  localDate, localMonth, weekStart, addDays, fmtDateTime, fmtInvoiceDate, money,
  normalizePhone, includesCI, paginate, safeFileName,
};
