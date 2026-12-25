// src/pages/admin/AdminJobsPage.js — every mechanic request, newest first.
import React, { useCallback, useEffect, useState } from 'react';
import { Car, Flag, MapPin, Radar, User, Wrench } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { bookingService } from '../../services/bookingService';
import PricePlate from '../../components/Cards/PricePlate';
import { VoicePlayer } from '../../components/Booking/VoiceNote';
import { placeLabel } from '../../config/requests';
import { Empty, Failed, Pager, PhotoRow, SearchBox, Skeleton, day, words } from '../../components/Admin/AdminBits';

const STATUSES = ['pending', 'searching', 'assigned', 'accepted', 'on_the_way', 'arrived', 'in_progress', 'completed', 'cancelled'];

// For when a customer can't open their own screen and phones for help.
const StartCodeButton = ({ job }) => {
  const [code, setCode] = useState('');
  if (code) return <p className="adm-note">Start code: <strong>{code}</strong>. Give it only to the customer.</p>;
  return <button type="button" className="adm-btn" onClick={() => bookingService.getStatus(job._id).then((j) => setCode(j.startCode || 'not needed now')).catch((e) => setCode(e.message))}>Show start code</button>;
};

const AdminJobsPage = () => {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    let live = true;
    setData(null);
    setError('');
    adminService.getServiceRequests({ status: status || undefined, search, page, limit: 12 }).then((d) => live && setData(d)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [status, search, page]);
  useEffect(() => load(), [load]);

  return (
    <>
      <div className="adm-bar">
        <SearchBox placeholder="Search by car or problem" onSearch={(q) => { setSearch(q); setPage(1); }} />
        <select className="adm-select" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Status">
          <option value="">All jobs</option>
          {STATUSES.map((s) => <option key={s} value={s}>{words(s)}</option>)}
        </select>
      </div>
      {error ? <Failed message={error} onRetry={load} /> : !data ? <Skeleton /> : data.serviceRequests.length === 0 ? (
        <Empty icon={Radar} title={status || search ? 'No jobs match' : 'No jobs yet'}>{status || search ? 'Try another word or status.' : 'When a driver asks for a mechanic, the job shows up here.'}</Empty>
      ) : (
        <ul className="adm-grid">
          {data.serviceRequests.map((j) => (
            <li key={j._id} className="adm-card adm-job">
              <header>
                <div><h3>{j.issue || words(j.serviceType)}</h3><p>{day(j.createdAt)}</p></div>
                <span className={`status-badge status-${j.status}`}>{words(j.status)}</span>
              </header>
              <ul className="adm-lines">
                <li><Car size={16} /> {[j.vehicle?.make, j.vehicle?.model, j.vehicle?.year].filter(Boolean).join(' ') || 'Car not given'}</li>
                <li><MapPin size={16} /> {j.location?.address || j.location?.city || 'Pin on the map'}</li>
                {j.landmark && <li><MapPin size={16} /> Landmark: {j.landmark}</li>}
                {j.place && j.place !== 'roadside' && <li><Wrench size={16} /> {placeLabel(j.place)}</li>}
                {j.tow?.destination && <li><Flag size={16} /> Tow to {j.tow.destination.address || 'a pin on the map'}</li>}
                <li><User size={16} /> {j.customer?.name || 'Deleted account'}</li>
                <li><Wrench size={16} /> {j.mechanic?.user?.name || 'No mechanic yet'}</li>
              </ul>
              {j.extras?.length > 0 && <p className="adm-note">Extra costs: {j.extras.map((x) => `${x.label}, PKR ${x.amount.toLocaleString('en-US')} (${{ approved: 'approved', declined: 'refused', pending: 'not answered' }[x.status]})`).join('; ')}</p>}
              <VoicePlayer url={j.voiceNote} />
              {j.visitOnly && <p className="adm-note">Closed with the visit fee only</p>}
              {j.cancellation?.late && <p className="adm-note">Cancelled late by the {j.cancellation.by}</p>}
              {['accepted', 'on_the_way', 'arrived'].includes(j.status) && <StartCodeButton job={j} />}
              {j.photos?.before?.length > 0 && <PhotoRow label="Before" photos={j.photos.before} />}
              {j.photos?.after?.length > 0 && <PhotoRow label="After" photos={j.photos.after} />}
              <footer>
                <PricePlate value={j.pricing?.finalPrice || j.pricing?.customerOffer} size="sm" />
                <span>{j.payment?.status === 'paid' ? 'Paid' : j.payment?.status === 'refunded' ? 'Refunded' : j.fixedJob ? 'Set price' : j.pricing?.finalPrice ? 'Agreed price' : 'Customer’s offer'}</span>
              </footer>
            </li>
          ))}
        </ul>
      )}
      {data && <Pager page={page} pages={data.pagination.pages} onPage={setPage} />}
    </>
  );
};

export default AdminJobsPage;
