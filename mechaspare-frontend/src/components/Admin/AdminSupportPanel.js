// src/components/Admin/AdminSupportPanel.js — messages sent from the contact forms.

import React, { useEffect, useState } from 'react';
import { LifeBuoy } from 'lucide-react';
import { supportService } from '../../services/supportService';
import { useToast } from '../../contexts/ToastContext';
import './AdminPanels.scss';

const AdminSupportPanel = () => {
  const { showToast } = useToast();
  const [tickets, setTickets] = useState(null);
  const [filter, setFilter] = useState('open');

  useEffect(() => {
    setTickets(null);
    supportService.all(filter === 'all' ? undefined : filter).then(setTickets).catch((e) => { setTickets([]); showToast(e.message, 'error'); });
  }, [filter, showToast]);

  const move = async (t, status) => {
    try {
      await supportService.setStatus(t._id, status);
      setTickets((list) => (filter === 'all' ? list.map((x) => (x._id === t._id ? { ...x, status } : x)) : list.filter((x) => x._id !== t._id)));
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  return (
    <div className="admin-dashboard__section admin-dashboard__section--full">
      <div className="section-header">
        <h2><LifeBuoy size={20} /> Support inbox</h2>
        <div className="tabs">
          {['open', 'in_progress', 'resolved', 'all'].map((f) => (
            <button type="button" key={f} className={filter === f ? 'is-on' : ''} onClick={() => setFilter(f)}>{f.replace('_', ' ')}</button>
          ))}
        </div>
      </div>
      {tickets === null ? <p className="no-data">Loading…</p> : tickets.length === 0 ? <p className="no-data">Nothing here.</p> : (
        <ul className="admin-tickets">
          {tickets.map((t) => (
            <li key={t._id}>
              <div className="admin-tickets__head">
                <strong>{t.subject}</strong>
                <span className="status-badge">{t.category}</span>
                <time>{new Date(t.createdAt).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' })}</time>
              </div>
              <p>{t.description}</p>
              <div className="admin-tickets__foot">
                <span>
                  {t.ticketNumber} from {t.user ? `${t.user.name} (${t.user.role})` : t.contact?.name}
                  {' '}<a href={`mailto:${t.user?.email || t.contact?.email}?subject=${encodeURIComponent(`Re: ${t.subject} [${t.ticketNumber}]`)}`}>{t.user?.email || t.contact?.email}</a>
                </span>
                <div>
                  {t.status !== 'in_progress' && t.status !== 'resolved' && <button type="button" onClick={() => move(t, 'in_progress')}>Start</button>}
                  {t.status !== 'resolved' && <button type="button" className="is-primary" onClick={() => move(t, 'resolved')}>Mark resolved</button>}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default AdminSupportPanel;
