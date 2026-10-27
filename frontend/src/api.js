const BASE = import.meta.env.VITE_API_URL || '';
const KEY = 'ts_token';

let token = localStorage.getItem(KEY) || '';
export const getToken = () => token;
export function setToken(t) {
  token = t || '';
  if (t) localStorage.setItem(KEY, t); else localStorage.removeItem(KEY);
}

export class ApiError extends Error {
  constructor(message, status, data) { super(message); this.status = status; this.data = data || {}; }
}

export const assetUrl = (p) => (p ? (p.startsWith('http') ? p : BASE + p) : '');

function qs(query) {
  if (!query) return '';
  const p = new URLSearchParams();
  Object.entries(query).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, v); });
  const s = p.toString();
  return s ? '?' + s : '';
}

async function request(path, { method = 'GET', body, query, form, blob } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  let res;
  try {
    res = await fetch(`${BASE}/api${path}${qs(query)}`, { method, headers, body: payload });
  } catch {
    throw new ApiError('Cannot reach the server. Check your connection and that the backend is running.', 0);
  }
  if (!res.ok) {
    let data = {};
    try { data = await res.json(); } catch { /* not json */ }
    if (res.status === 401 && token) window.dispatchEvent(new Event('ts-unauthorized'));
    throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data);
  }
  if (blob) return res.blob();
  return res.json();
}

export const api = {
  get: (p, query) => request(p, { query }),
  post: (p, body) => request(p, { method: 'POST', body: body || {} }),
  put: (p, body) => request(p, { method: 'PUT', body: body || {} }),
  del: (p) => request(p, { method: 'DELETE' }),
  upload: (p, form, method = 'POST') => request(p, { method, form }),
  blob: (p, query) => request(p, { query, blob: true }),
  /** fetch a file with the auth header and save it */
  async download(p, query, filename) {
    const b = await request(p, { query, blob: true });
    const url = URL.createObjectURL(b);
    const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
  /** open a PDF in a new tab (needs the auth header, so it goes through a blob) */
  async openPdf(p) {
    const win = window.open('', '_blank'); // opened synchronously so mobile browsers do not block it
    try {
      const b = await request(p, { blob: true });
      const url = URL.createObjectURL(b);
      if (win) win.location.href = url; else window.location.href = url;
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) { if (win) win.close(); throw e; }
  },
};
