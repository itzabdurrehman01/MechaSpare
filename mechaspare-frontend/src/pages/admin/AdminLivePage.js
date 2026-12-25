// src/pages/admin/AdminLivePage.js — jobs and working mechanics on the map right now.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Radar } from 'lucide-react';
import api from '../../services/apiService';
import LiveMap from '../../components/Map/LiveMap';
import { Empty, Failed, Skeleton, Tabs, pkr, words } from '../../components/Admin/AdminBits';

const EVERY = 15_000;

const AdminLivePage = () => {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [show, setShow] = useState('all');
  const [picked, setPicked] = useState('');
  const load = useCallback(() => api.get('/admin/live').then((r) => { setData(r.data); setError(''); }).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); const timer = setInterval(load, EVERY); return () => clearInterval(timer); }, [load]);

  const jobs = useMemo(() => (data?.jobs || []).filter((j) => show === 'all' || (show === 'waiting') === (j.status === 'pending')), [data, show]);
  const markers = useMemo(() => [
    ...jobs.map((j) => ({ id: j._id, type: 'job', position: j.at, label: pkr(j.price) })),
    ...(data?.mechanics || []).map((m) => ({ id: m._id, type: 'mechanic', position: m.at, label: `${m.name.split(' ')[0]}${m.busy ? ', on a job' : ''}` })),
  ], [jobs, data]);
  const fit = useMemo(() => markers.map((m) => m.position), [markers]);

  if (!data) return error ? <Failed message={error} onRetry={load} /> : <Skeleton />;
  const free = data.mechanics.filter((m) => !m.busy).length;
  return (
    <>
      <div className="adm-bar"><Tabs label="Jobs" value={show} onChange={setShow} options={[['all', 'All jobs'], ['waiting', 'Waiting for a mechanic'], ['active', 'Being done']]} /></div>
      <p className="adm-note">{data.mechanics.length} {data.mechanics.length === 1 ? 'mechanic is' : 'mechanics are'} online, {free} free. Updated every {EVERY / 1000} seconds.</p>
      <div className="adm-live"><LiveMap markers={markers} fit={fit} zoom={11} onMarkerClick={(m) => setPicked(m.id)} /></div>
      {jobs.length === 0 ? <Empty icon={Radar} title="No open jobs right now">Requests and jobs show here while they’re open.</Empty> : (
        <ul className="adm-live__list">
          {jobs.map((j) => (
            <li key={j._id} className={picked === j._id ? 'is-picked' : ''}>
              <div><strong>{j.issue}</strong><span>{j.address || 'Pin on the map'}</span></div>
              <div><strong>{pkr(j.price)}</strong><span>{[j.customer, j.mechanic].filter(Boolean).join(' and ')}</span></div>
              <span className={`status-badge status-${j.status}`}>{j.status === 'pending' ? `Asking within ${j.searchKm || '?'} km` : words(j.status)}</span>
            </li>
          ))}
        </ul>
      )}
      <Link to="/admin/jobs" className="adm-link">See every job</Link>
    </>
  );
};

export default AdminLivePage;
