import { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Lock, ArrowLeft, User, Eye, EyeOff, ShieldCheck, Boxes, ClipboardList, FileText,
  CheckCircle, ArrowRight, Mail,
} from 'lucide-react';
import { useAuth } from '../auth';
import { api,  } from '../api';
import { Field } from '../ui';
import logo from '../assets/logo.png';


const FEATURES = [
  { icon: Boxes, title: 'Inventory control', text: 'Track stock levels and update products in real time.' },
  { icon: ClipboardList, title: 'Orders management', text: 'Confirm, process and dispatch customer orders.' },
  { icon: FileText, title: 'Invoices & sales reports', text: 'Generate PDF invoices and review your sales.' },
];

function Logo({ className = '' }) {
  return (
    <img
      className={`lg-logo ${className}`}
      src={logo}
      alt="TechShop"
      onError={(e) => { e.target.style.display = 'none'; }}
    />
  );
}

export function Shell({ title, subtitle, children }) {
  return (
    <div className="lg">
      {/* Brand panel (desktop) */}
      <aside className="lg-brand">
        <span className="lg-blob lg-blob-1" />
        <span className="lg-blob lg-blob-2" />

        <div className="lg-brand-inner">
          <div className="lg-brand-logo"><Logo /></div>

          <div className="lg-brand-copy">
            <span className="lg-brand-pill"><ShieldCheck size={14} /> Partner &amp; Staff Portal</span>
            <h2>Everything you need to run the store, in one place.</h2>
            <p>Secure access for authorised staff and sellers.</p>

            <ul className="lg-features">
              {FEATURES.map(({ icon: Icon, title: t, text }) => (
                <li key={t}>
                  <span className="lg-feature-ico"><Icon size={20} /></span>
                  <div>
                    <b>{t}</b>
                    <small>{text}</small>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>

      {/* Form panel */}
      <main className="lg-main">
        <div className="lg-card">
          <Link to="/" className="lg-back">
            <ArrowLeft size={16} /> Return to Storefront
          </Link>

          <div className="lg-card-logo"><Logo /></div>

          <span className="lg-pill"><Lock size={12} /> Partner &amp; Staff Only</span>
          <h1 className="lg-title">{title}</h1>
          {subtitle && <p className="lg-subtitle">{subtitle}</p>}

          {children}
        </div>
      </main>
    </div>
  );
}

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [id, setId] = useState('');
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    if (e) e.preventDefault();
    setErr(''); setBusy(true);
    try {
      const u = await login(id, pw);
      // If admin, go to dashboard, else go to orders or destination
      if (loc.state?.from && loc.state.from !== '/login') {
        nav(loc.state.from, { replace: true });
      } else {
        nav(u.role === 'admin' ? '/admin/dashboard' : '/orders', { replace: true });
      }
    }
    catch (ex) { setErr(ex.message); } finally { setBusy(false); }
  }

  const fillDemo = (demoId, demoPw) => {
    setId(demoId);
    setPw(demoPw);
  };

  return (
    <Shell
      title="Welcome back"
      subtitle="Sign in to manage inventory, orders, invoices and sales reports."
    >
      <form onSubmit={submit} className="lg-form">
        {err && <div className="lg-alert lg-alert-error" role="alert">{err}</div>}

        <Field label="Email or Username">
          <div className="lg-input">
            <User size={18} className="lg-input-ico" />
            <input
              autoFocus
              autoComplete="username"
              value={id}
              onChange={(e) => setId(e.target.value)}
              placeholder="e.g. admin@techshop.pk"
              required
            />
          </div>
        </Field>

        <Field label="Password">
          <div className="lg-input">
            <Lock size={18} className="lg-input-ico" />
            <input
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              placeholder="Enter your password"
              required
            />
            <button
              type="button"
              className="lg-eye"
              onClick={() => setShow(!show)}
              aria-label={show ? 'Hide password' : 'Show password'}
            >
              {show ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </Field>

        <div className="lg-row-end">
          <Link to="/forgot-password" className="lg-link">Forgot password?</Link>
        </div>

        <button className="lg-submit" disabled={busy}>
          {busy ? <><span className="lg-spin" /> Signing in...</> : <>Sign In <ArrowRight size={18} /></>}
        </button>

        <div className="lg-divider"><span>Quick demo access</span></div>

        <div className="lg-demo">
          <button
            type="button"
            className="lg-demo-btn"
            onClick={() => fillDemo('admin@techshop.pk', 'Admin@123')}
          >
            <ShieldCheck size={16} /> Admin demo
          </button>
          <button
            type="button"
            className="lg-demo-btn"
            onClick={() => fillDemo('sales@techshop.pk', 'Sales@123')}
          >
            <ClipboardList size={16} /> Sales demo
          </button>
        </div>
      </form>
    </Shell>
  );
}

export function ForgotPassword() {
  const [id, setId] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault(); setErr(''); setBusy(true);
    try {
      setMsg((await api.post('/auth/forgot-password', { identifier: id })).message);
    } catch (ex) {
      setErr(ex.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell
      title="Reset your password"
      subtitle="Enter your registered staff email or username and we will send you a reset link."
    >
      {msg ? (
        <div className="lg-alert lg-alert-success"><CheckCircle size={18} /> {msg}</div>
      ) : (
        <form onSubmit={submit} className="lg-form">
          {err && <div className="lg-alert lg-alert-error" role="alert">{err}</div>}
          <Field label="Email or Username">
            <div className="lg-input">
              <Mail size={18} className="lg-input-ico" />
              <input autoFocus value={id} onChange={(e) => setId(e.target.value)} placeholder="Enter your email or username" required />
            </div>
          </Field>
          <button className="lg-submit" disabled={busy}>
            {busy ? <><span className="lg-spin" /> Sending...</> : 'Send Reset Link'}
          </button>
        </form>
      )}
      <Link to="/login" className="lg-back-link"><ArrowLeft size={15} /> Back to Sign In</Link>
    </Shell>
  );
}

export function ResetPassword() {
  const [sp] = useSearchParams();
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [show, setShow] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');

  async function submit(e) {
    e.preventDefault(); setErr('');
    if (pw !== pw2) return setErr('Passwords do not match');
    try {
      await api.post('/auth/reset-password', { token: sp.get('token'), password: pw });
      setDone(true);
    } catch (ex) {
      setErr(ex.message);
    }
  }

  return (
    <Shell title="Choose a new password" subtitle="Pick a strong password you have not used before.">
      {done ? (
        <div className="lg-alert lg-alert-success">
          <CheckCircle size={18} /> Password updated successfully. You can now sign in.
        </div>
      ) : (
        <form onSubmit={submit} className="lg-form">
          {err && <div className="lg-alert lg-alert-error" role="alert">{err}</div>}
          <Field label="New Password" hint="At least 8 characters, with letters and numbers">
            <div className="lg-input">
              <Lock size={18} className="lg-input-ico" />
              <input
                type={show ? 'text' : 'password'}
                autoComplete="new-password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                required
              />
              <button type="button" className="lg-eye" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>
                {show ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </Field>
          <Field label="Confirm Password">
            <div className="lg-input">
              <Lock size={18} className="lg-input-ico" />
              <input
                type={show ? 'text' : 'password'}
                autoComplete="new-password"
                value={pw2}
                onChange={(e) => setPw2(e.target.value)}
                required
              />
            </div>
          </Field>
          <button className="lg-submit">Update Password</button>
        </form>
      )}
      <Link to="/login" className="lg-back-link"><ArrowLeft size={15} /> Go to Sign In</Link>
    </Shell>
  );
}