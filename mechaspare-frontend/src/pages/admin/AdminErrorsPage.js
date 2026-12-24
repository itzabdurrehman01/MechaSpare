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
  const [emails, setEmails] = useState(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const refreshCounts = useAdminStore((s) => s.refresh);
  const load = useCallback(() => {
    let live = true;
    setList(null);
    setError('');
    api.get('/errors', { params: { status } }).then((r) => { if (live) { setList(r.data.errors); setEmails(r.data.emails); } }).catch((e) => live && setError(e.message));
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

  const retryEmails = async () => {
    setSending(true);
    try {
      const { sent, waiting } = (await api.post('/errors/emails/retry')).data;
      showToast(waiting ? 'The email service is still refusing them' : sent === 1 ? 'Email sent' : `${sent} emails sent`, waiting ? 'error' : 'success');
      setEmails((m) => ({ ...m, waiting }));
      refreshCounts();
    } catch (err) { showToast(err.message, 'error'); } finally { setSending(false); }
  };

  return (
    <>
      {emails?.waiting > 0 && (
        <section className="adm-card adm-waiting">
          <h3>{emails.waiting === 1 ? '1 email is waiting to go out' : `${emails.waiting} emails are waiting to go out`}</h3>
          {emails.blockedAddress ? (
            <p>The website moved to a new server address, and Brevo wants your approval first. Open Brevo, choose “Unauthorized IP addresses”, and approve <strong dir="ltr">{emails.blockedAddress}</strong>. Then send them here.</p>
          ) : <p>The email service refused them. They’re tried again every 5 minutes.</p>}
          <div className="adm-actions">
            {emails.blockedAddress && <a className="adm-btn" href="https://app.brevo.com/security/authorised_ips" target="_blank" rel="noreferrer">Open Brevo</a>}
            <button type="button" className="adm-btn adm-btn--main" disabled={sending} onClick={retryEmails}>{sending ? 'Sending…' : 'Send them now'}</button>
          </div>
        </section>
      )}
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
