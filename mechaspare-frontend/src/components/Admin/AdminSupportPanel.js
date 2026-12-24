// src/components/Admin/AdminSupportPanel.js — messages sent from the contact forms.

import React, { useCallback, useEffect, useState } from 'react';
import { Check, Inbox, Mail } from 'lucide-react';
import { supportService } from '../../services/supportService';
import { useToast } from '../../contexts/ToastContext';
import { useAdminStore } from '../../stores/adminStore';
import { Empty, Failed, Skeleton, Tabs, words } from './AdminBits';

const TABS = [['open', 'New'], ['in_progress', 'In progress'], ['resolved', 'Resolved'], ['all', 'All']];

const AdminSupportPanel = () => {
  const { showToast } = useToast();
  const [tickets, setTickets] = useState(null);
  const [filter, setFilter] = useState('open');
  const [error, setError] = useState('');
  const refreshCounts = useAdminStore((st) => st.refresh);

  const load = useCallback(() => {
    let live = true;
    setTickets(null);
    setError('');
    supportService.all(filter === 'all' ? undefined : filter).then((t) => live && setTickets(t)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [filter]);
  useEffect(() => load(), [load]);

  const move = async (t, status) => {
    try {
      await supportService.setStatus(t._id, status);
      setTickets((list) => (filter === 'all' ? list.map((x) => (x._id === t._id ? { ...x, status } : x)) : list.filter((x) => x._id !== t._id)));
      refreshCounts();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  return (
    <>
      <div className="adm-bar"><Tabs label="Messages" value={filter} onChange={setFilter} options={TABS} /></div>
      {error ? <Failed message={error} onRetry={load} /> : tickets === null ? <Skeleton /> : tickets.length === 0 ? (
        <Empty icon={Inbox} title={filter === 'open' ? 'Inbox is empty' : 'Nothing here'}>{filter === 'open' ? 'New messages from the contact form arrive here.' : 'Choose another tab to see more messages.'}</Empty>
      ) : (
        <ul className="adm-list">
          {tickets.map((t) => {
            const name = t.user?.name || t.contact?.name || 'Visitor';
            const email = t.user?.email || t.contact?.email;
            return (
              <li key={t._id} className="adm-card adm-ticket">
                <header>
                  <span className="adm-face" aria-hidden="true">{name.charAt(0)}</span>
                  <div><h3>{t.subject}</h3><p>{name}{t.user ? `, ${t.user.role}` : ''}, {new Date(t.createdAt).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' })}</p></div>
                  <span className="status-badge">{words(t.category)}</span>
                </header>
                <p className="adm-ticket__text">{t.description}</p>
                <footer>
                  <span className="adm-note">{t.ticketNumber}</span>
                  <div className="adm-actions">
                    {email && <a className="adm-btn adm-btn--main" href={`mailto:${email}?subject=${encodeURIComponent(`Re: ${t.subject} [${t.ticketNumber}]`)}`}><Mail size={16} /> Reply by email</a>}
                    {t.status !== 'in_progress' && t.status !== 'resolved' && <button type="button" className="adm-btn" onClick={() => move(t, 'in_progress')}>Start</button>}
                    {t.status !== 'resolved' && <button type="button" className="adm-btn" onClick={() => move(t, 'resolved')}><Check size={16} /> Mark resolved</button>}
                  </div>
                </footer>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
};

export default AdminSupportPanel;
