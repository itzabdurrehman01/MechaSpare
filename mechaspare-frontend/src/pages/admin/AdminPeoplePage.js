// src/pages/admin/AdminPeoplePage.js — find an account, and shut it out or let it back in.
import React, { useCallback, useEffect, useState } from 'react';
import { Mail, Phone, Users } from 'lucide-react';
import api from '../../services/apiService';
import { useToast } from '../../contexts/ToastContext';
import { Empty, Failed, Pager, ReasonForm, SearchBox, Skeleton, Tabs, day } from '../../components/Admin/AdminBits';

const ROLE = { customer: 'Driver', mechanic: 'Mechanic', admin: 'Admin' };

const Person = ({ u, onDone }) => {
  const { showToast } = useToast();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = async (banned, reason) => {
    setBusy(true);
    try {
      const { data } = await api.put(`/admin/users/${u._id}/ban`, { banned, reason });
      showToast(data.message, 'success');
      onDone();
    } catch (e) { showToast(e.message, 'error'); setBusy(false); }
  };
  return (
    <li className="adm-card">
      <header>
        <span className="adm-face" aria-hidden="true">{u.name?.charAt(0)}</span>
        <div><h3>{u.name}</h3><p>{ROLE[u.role]}, joined {day(u.createdAt)}</p></div>
        {!u.isActive && <span className="status-badge status-cancelled">{u.ban?.at ? 'Banned' : 'Closed'}</span>}
      </header>
      <div className="adm-contact">
        {u.phone && <a href={`tel:${u.phone}`}><Phone size={15} /> {u.phone}</a>}
        {u.email && <a href={`mailto:${u.email}`}><Mail size={15} /> {u.email}</a>}
      </div>
      {u.ban?.reason && <p className="adm-note">Banned on {day(u.ban.at)}: {u.ban.reason}</p>}
      {u.role !== 'admin' && (asking
        ? <ReasonForm label={`Why are you banning ${u.name}? This is kept for your own records.`} confirm="Ban this account" busy={busy} onConfirm={(r) => set(true, r)} onCancel={() => setAsking(false)} />
        : <div className="adm-actions">{u.isActive ? <button type="button" className="adm-btn" onClick={() => setAsking(true)}>Ban</button> : u.ban?.at && <button type="button" className="adm-btn" disabled={busy} onClick={() => set(false)}>Let them back in</button>}</div>)}
    </li>
  );
};

const AdminPeoplePage = () => {
  const [status, setStatus] = useState('active');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    let live = true;
    setData(null);
    setError('');
    api.get('/admin/users', { params: { status, search: search || undefined, page, limit: 12 } }).then((r) => live && setData(r.data)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [status, search, page]);
  useEffect(() => load(), [load]);
  return (
    <>
      <div className="adm-bar">
        <SearchBox placeholder="Search by name, email or phone" onSearch={(q) => { setSearch(q); setPage(1); }} />
        <Tabs label="People" value={status} onChange={(s) => { setStatus(s); setPage(1); }} options={[['active', 'Using MechaSpare'], ['inactive', 'Banned or closed']]} />
      </div>
      {error ? <Failed message={error} onRetry={load} /> : !data ? <Skeleton /> : data.users.length === 0
        ? <Empty icon={Users} title="Nobody here">{search ? 'Try another name, email or phone number.' : 'Accounts you ban are listed here.'}</Empty>
        : <ul className="adm-grid">{data.users.map((u) => <Person key={u._id} u={u} onDone={load} />)}</ul>}
      {data && <Pager page={page} pages={data.pagination.pages} onPage={setPage} />}
    </>
  );
};

export default AdminPeoplePage;
