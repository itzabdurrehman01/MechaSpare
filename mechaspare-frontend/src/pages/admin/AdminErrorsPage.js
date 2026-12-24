// src/pages/admin/AdminErrorsPage.js — things that broke on the server or the website.
import React, { useCallback, useEffect, useState } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import api from '../../services/apiService';
import { useToast } from '../../contexts/ToastContext';
import { useAdminStore } from '../../stores/adminStore';
import { Empty, Failed, Skeleton, Tabs } from '../../components/Admin/AdminBits';

const SOURCE = { server: 'Server', website: 'Website', email: 'Email' };
const when = (v) => new Date(v).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' });

const AdminErrorsPage = () => {
  const { showToast } = useToast();
  const [status, setStatus] = useState('open');
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const refreshCounts = useAdminStore((s) => s.refresh);
  const load = useCallback(() => {
    let live = true;
    setList(null);
    setError('');
    api.get('/errors', { params: { status } }).then((r) => live && setList(r.data.errors)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [status]);
  useEffect(() => load(), [load]);
  const resolve = async (e) => {
    try {
      await api.put(`/errors/${e._id}/resolve`);
      setList((l) => l.filter((x) => x._id !== e._id));
      refreshCounts();
    } catch (err) { showToast(err.message, 'error'); }
  };

  return (
    <>
      <div className="adm-bar">
        <Tabs label="Errors" value={status} onChange={setStatus} options={[['open', 'Open'], ['resolved', 'Fixed']]} />
        <p className="adm-note">New ones are emailed to you. An error comes back here if it happens again.</p>
      </div>
      {error ? <Failed message={error} onRetry={load} /> : list === null ? <Skeleton /> : list.length === 0 ? (
        <Empty icon={ShieldCheck} title={status === 'open' ? 'Nothing is broken' : 'Nothing here'}>{status === 'open' ? 'If the server or a page fails, it’s listed here.' : 'Errors you mark as fixed move here for 30 days.'}</Empty>
      ) : (
        <ul className="adm-list">
          {list.map((e) => (
            <li key={e._id} className="adm-card adm-error">
              <header>
                <div><h3>{e.message}</h3><p>{e.where ? `${e.where}. ` : ''}{e.count === 1 ? 'Happened once' : `Happened ${e.count} times`}, last on {when(e.lastAt)}</p></div>
                <span className="status-badge">{SOURCE[e.source]}</span>
              </header>
              {e.stack && <details><summary>Details for a developer</summary><pre>{e.stack}</pre></details>}
              {!e.resolved && <div className="adm-actions"><button type="button" className="adm-btn" onClick={() => resolve(e)}><Check size={16} /> Mark as fixed</button></div>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
};

export default AdminErrorsPage;
