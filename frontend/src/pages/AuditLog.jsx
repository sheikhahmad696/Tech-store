import { useEffect, useState } from 'react';
import { api } from '../api';
import { Empty, ErrorBox, Loading, PageHead, Pagination, SearchBox, useFetch } from '../ui';
import { fmtDateTime, useDebounce } from '../utils';

export default function AuditLog() {
  const [q, setQ] = useState('');
  const dq = useDebounce(q);
  const [f, setF] = useState({ action: '', user_id: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const actions = useFetch(() => api.get('/audit/actions'), []);
  const users = useFetch(() => api.get('/users'), []);
  useEffect(() => setPage(1), [dq, f.action, f.user_id, f.from, f.to]);
  const list = useFetch(() => api.get('/audit', { q: dq, ...f, page, pageSize: 30 }), [dq, f.action, f.user_id, f.from, f.to, page]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <>
      <PageHead title="Activity log" subtitle="Who changed what, and when" />
      <div className="toolbar"><SearchBox value={q} onChange={setQ} placeholder="Search activity" /></div>
      <div className="card filters">
        <label className="field"><span className="field-label">Action</span><select value={f.action} onChange={set('action')}><option value="">All</option>{actions.data?.actions.map((a) => <option key={a}>{a}</option>)}</select></label>
        <label className="field"><span className="field-label">User</span><select value={f.user_id} onChange={set('user_id')}><option value="">Everyone</option>{users.data?.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
        <label className="field"><span className="field-label">From</span><input type="date" value={f.from} onChange={set('from')} /></label>
        <label className="field"><span className="field-label">To</span><input type="date" value={f.to} onChange={set('to')} /></label>
      </div>
      {list.error && <ErrorBox message={list.error} onRetry={list.reload} />}
      {list.loading && !list.data && <Loading />}
      {list.data && (list.data.items.length === 0 ? <Empty icon="🕵️" title="No activity found" /> : (
        <>
          <div className="card no-pad">
            {list.data.items.map((a) => (
              <div key={a.id} className="log-row">
                <div className="log-top"><strong>{a.user_name}</strong><span className="muted-text">{fmtDateTime(a.created_at)}</span></div>
                <div>{a.action}{a.details ? <span className="muted-text"> - {a.details}</span> : ''}</div>
                {(a.old_value || a.new_value) && <div className="log-diff">{a.old_value && <span className="old">{a.old_value}</span>}{a.old_value && a.new_value && ' → '}{a.new_value && <span className="new">{a.new_value}</span>}</div>}
              </div>
            ))}
          </div>
          <Pagination page={list.data.page} pageSize={list.data.pageSize} total={list.data.total} onChange={setPage} />
        </>
      ))}
    </>
  );
}
