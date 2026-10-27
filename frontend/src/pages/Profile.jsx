import { useState } from 'react';
import { useAuth } from '../auth';
import { api } from '../api';
import { Field, PageHead, useToast } from '../ui';

export default function Profile() {
  const { user, replaceToken, logout } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ current_password: '', new_password: '', confirm: '' });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault(); setErr('');
    if (f.new_password !== f.confirm) return setErr('New passwords do not match');
    try {
      const r = await api.post('/auth/change-password', { current_password: f.current_password, new_password: f.new_password });
      replaceToken(r.token);
      setF({ current_password: '', new_password: '', confirm: '' });
      toast.success('Password changed');
    } catch (ex) { setErr(ex.message); }
  }
  return (
    <>
      <PageHead title="My account" />
      <div className="grid-2">
        <div className="card">
          <h3>Profile</h3>
          <dl className="dl">
            <dt>Name</dt><dd>{user.name}</dd>
            <dt>Email</dt><dd>{user.email}</dd>
            <dt>Username</dt><dd>{user.username}</dd>
            <dt>Role</dt><dd>{user.role === 'admin' ? 'Administrator' : 'Team member'}</dd>
          </dl>
          <button className="btn btn-ghost" onClick={logout}>Sign out</button>
        </div>
        <form className="card form-stack" onSubmit={submit}>
          <h3>Change password</h3>
          {err && <div className="alert error">{err}</div>}
          <Field label="Current password"><input type="password" autoComplete="current-password" value={f.current_password} onChange={set('current_password')} required /></Field>
          <Field label="New password" hint="At least 8 characters, with letters and numbers"><input type="password" autoComplete="new-password" value={f.new_password} onChange={set('new_password')} required /></Field>
          <Field label="Confirm new password"><input type="password" autoComplete="new-password" value={f.confirm} onChange={set('confirm')} required /></Field>
          <button className="btn btn-primary">Change password</button>
        </form>
      </div>
    </>
  );
}
