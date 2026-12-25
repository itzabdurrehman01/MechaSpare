// src/pages/SharePage.js
// Public, read-only view of a shared trip (no account needed).
import React, { useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { MapPin, ShieldCheck, Loader2 } from 'lucide-react';
import LiveMap from '../components/Map/LiveMap';
import api from '../services/apiService';
import './SharePage.scss';
import { useT } from '../i18n';

const STATUS = {
  pending: 'Looking for a mechanic',
  assigned: 'Mechanic booked',
  accepted: 'Mechanic booked, getting ready',
  on_the_way: 'Mechanic on the way',
  arrived: 'Mechanic has arrived',
  in_progress: 'Mechanic is working on the car',
  completed: 'Job finished',
  cancelled: 'Job cancelled',
};

const SharePage = () => {
  const t = useT();
  const { token } = useParams();
  const [trip, setTrip] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const load = () => api.get(`/share/${encodeURIComponent(token)}`)
      .then((r) => { if (alive) { setTrip(r.data); setError(''); } })
      .catch((e) => alive && setError(e.response?.data?.message || 'This link isn’t working'));
    load();
    const t = setInterval(load, 10_000);
    return () => { alive = false; clearInterval(t); };
  }, [token]);

  const markers = useMemo(() => {
    if (!trip?.destination) return [];
    const list = [{ id: 'car', type: 'customer', position: trip.destination }];
    if (trip.mechanicPosition) list.push({ id: 'mech', type: 'mechanic', position: trip.mechanicPosition, label: trip.mechanicFirstName || 'Mechanic' });
    return list;
  }, [trip]);

  if (error) {
    return (
      <div className="share share--msg">
        <h1>{t(error)}</h1>
        <p>{t('Shared trips stop showing an hour after the job ends.')}</p>
        <Link to="/">{t('Go to MechaSpare')}</Link>
      </div>
    );
  }
  if (!trip) return <div className="share share--msg"><Loader2 className="spin" size={28} /></div>;

  return (
    <div className="share">
      <div className="share__map">
        <LiveMap center={trip.destination} centerKey={0} markers={markers} fit={markers.map((m) => m.position)} />
      </div>
      <section className="share__card" aria-live="polite">
        <p className="share__who"><ShieldCheck size={16} /> {trip.customerFirstName ? t('{customerFirstName} shared this trip with you', { customerFirstName: trip.customerFirstName }) : t('Shared trip')}</p>
        <h1>{t(STATUS[trip.status] || 'In progress')}</h1>
        {trip.mechanicFirstName && <p><strong>{trip.mechanicFirstName}</strong>{trip.mechanicVehicle ? `, ${trip.mechanicVehicle}` : ''}</p>}
        {trip.address && <p className="share__addr"><MapPin size={15} /> {trip.address}</p>}
        {trip.scheduleDate && <p>{t('Booked for {x}', { x: new Date(trip.scheduleDate).toLocaleString('en-PK', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) })}</p>}
        <p className="share__note">{t('Updates every few seconds. In an emergency call')}{' '}<a href="tel:1122">{t('Rescue 1122')}</a>{' '}{t('or')}{' '}<a href="tel:15">{t('Police 15')}</a>.</p>
      </section>
    </div>
  );
};

export default SharePage;
