import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { STATUS_TONE } from './utils';

// ---------- toasts + confirm dialog ----------
const UICtx = createContext(null);
export const useToast = () => useContext(UICtx).toast;
export const useConfirm = () => useContext(UICtx).confirm;

export function UIProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const idRef = useRef(0);

  const push = useCallback((type, message) => {
    const id = ++idRef.current;
    setToasts((t) => [...t, { id, type, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), type === 'error' ? 6000 : 3000);
  }, []);
  const toast = useRef({ success: (m) => push('success', m), error: (m) => push('error', m), info: (m) => push('info', m) }).current;
  const confirm = useCallback((opts) => new Promise((resolve) => setDialog({ ...opts, resolve })), []);
  const close = (v) => { dialog.resolve(v); setDialog(null); };

  return (
    <UICtx.Provider value={{ toast, confirm }}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.type}`}>{t.message}</div>)}
      </div>
      {dialog && (
        <Modal title={dialog.title || 'Are you sure?'} onClose={() => close(false)} small
          footer={<>
            <button className="btn btn-ghost" onClick={() => close(false)}>Cancel</button>
            <button className={`btn ${dialog.danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => close(true)}>{dialog.confirmText || 'Confirm'}</button>
          </>}>
          <p className="muted-text" style={{ margin: 0 }}>{dialog.message}</p>
        </Modal>
      )}
    </UICtx.Provider>
  );
}

// ---------- layout bits ----------
export function Modal({ title, onClose, children, footer, wide, small }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}${small ? ' small' : ''}`} role="dialog" aria-modal="true">
        <div className="modal-head"><h3>{title}</h3><button className="icon-btn" onClick={onClose} aria-label="Close">✕</button></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export const PageHead = ({ title, subtitle, children }) => (
  <div className="page-head">
    <div><h1>{title}</h1>{subtitle && <p className="muted-text">{subtitle}</p>}</div>
    {children && <div className="page-actions">{children}</div>}
  </div>
);

export const Loading = ({ text = 'Loading...' }) => <div className="center-note"><span className="spinner" /> {text}</div>;
export const Empty = ({ icon = '📭', title, children }) => (
  <div className="empty"><div className="empty-icon">{icon}</div><strong>{title}</strong>{children && <p className="muted-text">{children}</p>}</div>
);
export const ErrorBox = ({ message, onRetry }) => (
  <div className="alert error">{message}{onRetry && <button className="btn btn-sm btn-ghost" onClick={onRetry} style={{ marginLeft: 10 }}>Retry</button>}</div>
);
export const Badge = ({ tone = 'gray', children }) => <span className={`badge ${tone}`}>{children}</span>;
export const StatusBadge = ({ value }) => <Badge tone={STATUS_TONE[value] || 'gray'}>{value}</Badge>;

export function Field({ label, hint, children, full }) {
  return (
    <label className={`field${full ? ' full' : ''}`}>
      {label && <span className="field-label">{label}</span>}
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function SearchBox({ value, onChange, placeholder = 'Search...' }) {
  return (
    <div className="searchbox">
      <span aria-hidden="true">🔍</span>
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
      {value && <button className="icon-btn" onClick={() => onChange('')} aria-label="Clear search">✕</button>}
    </div>
  );
}

export function Pagination({ page, pageSize, total, onChange }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return total ? <div className="pager"><span className="muted-text">{total} result{total === 1 ? '' : 's'}</span></div> : null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <div className="pager">
      <button className="btn btn-sm btn-ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>← Prev</button>
      <span className="muted-text">{from}-{to} of {total}</span>
      <button className="btn btn-sm btn-ghost" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next →</button>
    </div>
  );
}

export function Img({ src, alt = '', className = '', fallback = '📦' }) {
  const [bad, setBad] = useState(false);
  useEffect(() => setBad(false), [src]);
  if (!src || bad) return <div className={`img-ph ${className}`} aria-label={alt}>{fallback}</div>;
  return <img className={className} src={src} alt={alt} loading="lazy" onError={() => setBad(true)} />;
}

export function Segmented({ options, value, onChange }) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button key={o.value} role="tab" aria-selected={value === o.value} className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function QtyStepper({ value, onChange, min = 1, max = 99999 }) {
  const set = (v) => onChange(Math.min(max, Math.max(min, Math.floor(Number(v)) || min)));
  return (
    <div className="stepper">
      <button type="button" onClick={() => set(value - 1)} disabled={value <= min} aria-label="Decrease">−</button>
      <input type="number" inputMode="numeric" value={value} min={min} max={max} onChange={(e) => set(e.target.value)} onFocus={(e) => e.target.select()} />
      <button type="button" onClick={() => set(value + 1)} disabled={value >= max} aria-label="Increase">+</button>
    </div>
  );
}

// ---------- data loading ----------
export function useFetch(fn, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: '' });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let off = false;
    setState((s) => ({ ...s, loading: true, error: '' }));
    fn().then((data) => !off && setState({ data, loading: false, error: '' }))
      .catch((e) => !off && setState({ data: null, loading: false, error: e.message }));
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}
