import { useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Badge, ErrorBox, Field, Loading, Modal, PageHead, useFetch, useToast } from '../ui';
import { fmtDateTime } from '../utils';

function UserForm({ initial, perms, defaults, onClose, onSaved }) {
  const toast = useToast();
  const editing = !!initial;
  const [f, setF] = useState(initial ? { name: initial.name, email: initial.email, username: initial.username, role: initial.role, active: initial.active, permissions: initial.role === 'admin' ? defaults : initial.permissions, password: '' }
    : { name: '', email: '', username: '', role: 'team', active: true, permissions: defaults, password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggle = (k) => setF({ ...f, permissions: f.permissions.includes(k) ? f.permissions.filter((x) => x !== k) : [...f.permissions, k] });

  async function save() {
    setErr(''); setBusy(true);
    try {
      const body = { ...f };
      if (!body.password) delete body.password;
      if (editing) await api.put(`/users/${initial.id}`, body); else await api.post('/users', body);
      toast.success(editing ? 'User updated' : 'User created'); onSaved();
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <Modal title={editing ? 'Edit user' : 'Add team member'} onClose={onClose} wide
      footer={<><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving...' : 'Save'}</button></>}>
      {err && <div className="alert error">{err}</div>}
      <div className="form-grid">
        <Field label="Full name"><input value={f.name} onChange={set('name')} /></Field>
        <Field label="Email"><input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Username" hint="Used to sign in (leave blank to use the part before @)"><input value={f.username} onChange={set('username')} /></Field>
        <Field label={editing ? 'New password (optional)' : 'Password'} hint="At least 8 characters, letters and numbers"><input type="text" autoComplete="off" value={f.password} onChange={set('password')} /></Field>
        <Field label="Role"><select value={f.role} onChange={set('role')}><option value="team">Team member / Sales</option><option value="admin">Admin</option></select></Field>
        {editing && <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Account active</label>}
        {f.role === 'team' && (
          <div className="field full">
            <span className="field-label">Permissions</span>
            <div className="perm-grid">{perms.map((p) => <label key={p.key} className="check"><input type="checkbox" checked={f.permissions.includes(p.key)} onChange={() => toggle(p.key)} /> {p.label}</label>)}</div>
          </div>
        )}
      </div>
    </Modal>
  );
}

export default function Users() {
  const { user: me } = useAuth();
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => api.get('/users'), []);
  const [form, setForm] = useState(null);

  async function toggleActive(u) {
    try { await api.put(`/users/${u.id}`, { active: !u.active }); toast.success(u.active ? 'User deactivated' : 'User activated'); reload(); } catch (e) { toast.error(e.message); }
  }
  return (
    <>
      <PageHead title="Team & users" subtitle="Create team members and control what they can do">
        <button className="btn btn-primary btn-sm" onClick={() => setForm({})}>+ Add user</button>
      </PageHead>
      {error && <ErrorBox message={error} onRetry={reload} />}
      {loading && !data && <Loading />}
      {data && (
        <div className="sk-grid">
          {data.users.map((u) => (
            <div key={u.id} className="card sk-card">
              <div className="row-between"><strong>{u.name}</strong><span>{u.role === 'admin' ? <Badge tone="indigo">Admin</Badge> : <Badge tone="blue">Team</Badge>} {!u.active && <Badge tone="red">Inactive</Badge>}</span></div>
              <div className="muted-text">{u.email} · @{u.username}</div>
              <div className="muted-text">{u.order_count} orders · last login {u.last_login ? fmtDateTime(u.last_login) : 'never'}</div>
              {u.role === 'team' && <div className="muted-text small">{data.permissions.filter((p) => u.permissions.includes(p.key)).map((p) => p.label).join(', ') || 'No permissions'}</div>}
              <div className="btn-row">
                <button className="btn btn-sm btn-ghost" onClick={() => setForm(u)}>Edit</button>
                {u.id !== me.id && <button className={`btn btn-sm btn-ghost${u.active ? ' danger' : ''}`} onClick={() => toggleActive(u)}>{u.active ? 'Deactivate' : 'Activate'}</button>}
              </div>
            </div>
          ))}
        </div>
      )}
      {form && data && <UserForm initial={form.id ? form : null} perms={data.permissions} defaults={data.default_permissions} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload(); }} />}
    </>
  );
}
