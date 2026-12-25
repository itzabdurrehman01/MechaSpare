// src/pages/mechanic/MechanicJobsPage.js
//
// Live feed of nearby requests. For each one the mechanic can take the
// customer's price or offer their own; the customer picks between offers.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { MapPin, Clock, Car, Users, Loader2, Navigation, AlertTriangle, Power, Star, Flame, Truck, UserCheck } from 'lucide-react';
import { Circle } from 'react-leaflet';
import api from '../../services/apiService';
import LiveMap from '../../components/Map/LiveMap';
import useMechanicLocation from '../../hooks/useMechanicLocation';
import { bookingService, pkr } from '../../services/bookingService';
import { useRealtime } from '../../services/realtime';
import { translate, useT } from '../../i18n';
import { issueText } from '../../i18n/issue';
import { useToast } from '../../contexts/ToastContext';
import { useMechanicStore } from '../../stores/mechanicStore';
import PhoneVerify from '../../components/Auth/PhoneVerify';
import { resolveAssetUrl } from '../../services/sparePartsService';
import '../../components/Booking/Booking.scss';
import PricePlate from '../../components/Cards/PricePlate';
import { FreeRepairs, PauseNotice } from '../../components/Booking/JobRules';
import './MechanicJobsPage.scss';

const ago = (date, t) => {
  const s = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 1000));
  if (s < 60) return t('just now');
  if (s < 3600) return t('{n} min ago', { n: Math.round(s / 60) });
  return t('{n} h ago', { n: Math.round(s / 3600) });
};

// Short beep for a new request (Web Audio, no asset needed).
const beep = () => {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.08, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.35);
  } catch { /* audio not allowed yet */ }
};

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// Same rule as worksAt on the server (utils/jobDispatch.js).
const inHours = (a) => {
  if (!a?.useHours) return true;
  const pk = new Date(Date.now() + 5 * 3600_000);
  const now = pk.toISOString().slice(11, 16);
  const { start, end } = Object.fromEntries(Object.entries(a.workingHours).map(([k, v]) => [k, String(v).padStart(5, '0')]));
  const on = (day) => !a.workingDays?.length || a.workingDays.includes(DAYS[(day + 7) % 7]);
  const today = pk.getUTCDay();
  if (start === end) return on(today);
  if (start < end) return on(today) && now >= start && now < end;
  return (now >= start && on(today)) || (now < end && on(today - 1));
};

const JobCard = ({ job, selected, onSelect, onOffer, busy }) => {
  const t = useT();
  const [custom, setCustom] = useState('');
  const [editing, setEditing] = useState(false);
  const waiting = job.myBidStatus === 'pending';

  const send = (amount) => { onOffer(job, amount); setEditing(false); setCustom(''); };

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: -12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: -30, height: 0, marginBottom: 0, padding: 0 }}
      transition={{ duration: 0.22 }}
      className={`req ${selected ? 'is-selected' : ''} ${job.isEmergency ? 'is-urgent' : ''}`}
      onClick={() => onSelect(job)}
    >
      <div className="req__top">
        <div>
          {job.tow ? <span className="req__urgent"><Truck size={13} /> {t('Tow')}</span> : job.isEmergency && <span className="req__urgent"><AlertTriangle size={13} /> {t('Roadside')}</span>}
          {job.isScheduled && <span className="req__booked">{t('Booked for {time}', { time: new Date(job.scheduleDate).toLocaleString('en-PK', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) })}</span>}
          <h3 className="req__issue">{issueText(t, job.issue)}</h3>
          {job.farAway && <span className="req__booked">{t('Far away: nobody closer has answered')}</span>}
          {job.images?.length > 0 && (
            <div className="photo-strip" onClick={(e) => e.stopPropagation()}>
              {job.images.map((u) => <a key={u} href={resolveAssetUrl(u)} target="_blank" rel="noreferrer"><img src={resolveAssetUrl(u)} alt={t('Problem')} loading="lazy" /></a>)}
            </div>
          )}
        </div>
        <div className="req__offer">
          <span>{job.fixedJob ? t('Set price') : t('Customer offers')}</span>
          <PricePlate value={job.customerOffer} />
        </div>
      </div>

      {job.customer?.warning && (
        <p className="req__careful"><AlertTriangle size={17} aria-hidden="true" /> <span>{job.customer.warning === 'fake'
          ? t('Be careful: another mechanic reported that nobody was at the car on an earlier request. Call the customer before you drive.')
          : t('Be careful: this customer cancelled late more than once in the last 30 days.')}</span></p>
      )}

      <ul className="req__facts">
        <li><Car size={14} /> {job.vehicle}</li>
        <li><MapPin size={14} /> {job.location}</li>
        {job.tow && <li><Truck size={14} /> {t('Take it to {place}, about {km} km', { place: job.tow.address || t('the place on the map'), km: job.tow.km })}</li>}
        <li><Navigation size={14} /> {job.distance != null ? t('{km} km, about {min} min', { km: job.distance, min: job.eta }) : t('Distance unknown')}</li>
        <li><Clock size={14} /> {ago(job.createdAt, t)}</li>
        {job.customerRating && <li><Star size={14} /> {t(job.customerRating.count === 1 ? 'Customer rated {n} by {count} mechanic' : 'Customer rated {n} by {count} mechanics', { n: job.customerRating.average, count: job.customerRating.count })}</li>}
        {job.customer && <li><UserCheck size={14} /> {job.customer.finished === 0 ? t('First job with MechaSpare') : t(job.customer.finished === 1 ? 'Customer has {n} finished job' : 'Customer has {n} finished jobs', { n: job.customer.finished })}</li>}
        {job.offersCount > 0 && <li><Users size={14} /> {t(job.offersCount === 1 ? '{n} offer so far' : '{n} offers so far', { n: job.offersCount })}</li>}
      </ul>

      {waiting && !editing ? (
        <div className="req__waiting" onClick={(e) => e.stopPropagation()}>
          <span><Loader2 className="spin" size={15} /> {t('You offered {price}. Waiting for the customer.', { price: pkr(job.myBid) })}</span>
          <button type="button" onClick={() => setEditing(true)}>{t('Change')}</button>
        </div>
      ) : (
        <div className="req__actions" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="req__accept" disabled={busy} onClick={() => send(job.customerOffer)}>
            {busy ? <Loader2 className="spin" size={18} /> : job.fixedJob ? t('Take job for {price}', { price: pkr(job.customerOffer) }) : t('Accept for {price}', { price: pkr(job.customerOffer) })}
          </button>
          {job.fixedJob ? <p className="req__set">{t('The first mechanic to take it gets the job.')}</p> : <div className="req__counter">
            <span>{t('Or offer')}</span>
            {[100, 200, 400].filter((d) => !job.range || job.customerOffer + d <= job.range.max).map((d) => (
              <button type="button" key={d} disabled={busy} onClick={() => send(job.customerOffer + d)}>{pkr(job.customerOffer + d)}</button>
            ))}
            <form onSubmit={(e) => { e.preventDefault(); if (Number(custom) >= 100) send(Number(custom)); }}>
              <input
                inputMode="numeric"
                placeholder={t('Your price')}
                aria-label={t('Your price in PKR')}
                value={custom}
                onChange={(e) => setCustom(e.target.value.replace(/\D/g, ''))}
              />
              <button type="submit" disabled={busy || Number(custom) < 100}>{t('Send')}</button>
            </form>
            {job.range && <p className="req__range">{t('Offers for this job here can be from {min} to {max}. A fair price is about {fair}.', { min: pkr(job.range.min), max: pkr(job.range.max), fair: pkr(job.range.fair) })}</p>}
          </div>}
        </div>
      )}
    </motion.li>
  );
};

const MechanicJobsPage = () => {
  const navigate = useNavigate();
  const t = useT();
  const { showToast } = useToast();
  const { profile, online, setOnline, load: loadProfile } = useMechanicStore();
  const [radius, setRadius] = useState(25);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [demand, setDemand] = useState(null);
  const toggleDemand = async () => {
    if (demand) { setDemand(null); return; }
    try {
      const { data } = await api.get('/mechanics/demand', { params: { days: 14 } });
      const max = Math.max(1, ...data.cells.map((c) => c.count));
      const fmtHour = (h) => `${((h + 11) % 12) + 1}${h < 12 ? 'am' : 'pm'}`;
      const peak = data.total ? data.hours.map((n, h) => [n, h]).sort((a, b) => b[0] - a[0]).slice(0, 3).filter(([n]) => n > 0).map(([, h]) => `${fmtHour(h)}–${fmtHour((h + 1) % 24)}`).join(', ') : '';
      setDemand({ ...data, max, peak });
    } catch (e) {
      setDemand(null);
    }
  };
  const [activeJob, setActiveJob] = useState(null);
  const [paused, setPaused] = useState(null);
  const knownIds = useRef(new Set());

  const fallback = useMemo(() => {
    const c = profile?.user?.location?.coordinates;
    return Array.isArray(c) && c.length === 2 ? c.map(Number) : null;
  }, [profile]);
  const { position, denied } = useMechanicLocation(online, { minSeconds: 45, minMetres: 100, fallback });

  useEffect(() => {
    loadProfile();
    bookingService.activeJob().then(setActiveJob).catch(() => {});
  }, [loadProfile]);

  const load = useCallback(async () => {
    try {
      const list = await bookingService.availableJobs(radius);
      list.forEach((j) => knownIds.current.add(String(j._id)));
      setJobs(list);
      setLoadError(null);
    } catch (e) {
      setLoadError(e.message);
    } finally {
      setLoading(false);
    }
  }, [radius]);

  useEffect(() => {
    if (!online) { setJobs([]); setLoading(false); return undefined; }
    setLoading(true);
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [online, load]);

  // ---- live events ----
  const upsert = (job) => setJobs((list) => {
    const i = list.findIndex((j) => String(j._id) === String(job._id));
    if (i === -1) return [job, ...list];
    const next = [...list];
    next[i] = { ...next[i], ...job };
    return next;
  });
  const drop = (id) => setJobs((list) => list.filter((j) => String(j._id) !== String(id)));

  useRealtime('new-job', (job) => {
    if (!online || !job) return;
    if (!knownIds.current.has(String(job._id))) {
      knownIds.current.add(String(job._id));
      beep();
      showToast(job.distance != null ? translate('New request {km} km away: {price}', { km: job.distance, price: pkr(job.customerOffer) }) : translate('New request nearby: {price}', { price: pkr(job.customerOffer) }), 'info');
    }
    upsert(job);
  });
  useRealtime('job-updated', (job) => {
    if (!online || !job) return;
    upsert({ _id: job._id, customerOffer: job.customerOffer, offersCount: job.offersCount });
  });
  useRealtime('job-taken', ({ serviceRequestId }) => drop(serviceRequestId));
  useRealtime('job-removed', (p) => drop(p?.serviceRequestId || p?._id));
  useRealtime('offer-declined', ({ serviceRequestId }) => {
    drop(serviceRequestId);
    showToast('A customer chose another offer.', 'info');
  });
  useRealtime('offer-accepted', ({ serviceRequestId, price }) => {
    beep();
    showToast(translate('The job is yours for {price}. Head to the customer.', { price: pkr(price) }), 'success');
    navigate(`/mechanic/job/${serviceRequestId}`);
  });

  const toggleOnline = async () => {
    const next = !online;
    try {
      await setOnline(next);
      showToast(next ? "You're online. New requests nearby will appear here." : "You're offline. You won't get new requests.", 'info');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const makeOffer = async (job, amount) => {
    setBusyId(job._id);
    try {
      const res = await bookingService.makeOffer(job._id, amount);
      if (res.booked) { navigate(`/mechanic/job/${job._id}`); return; }
      upsert({ _id: job._id, myBid: amount, myBidStatus: 'pending' });
      showToast(res.message || 'Offer sent', 'success');
    } catch (e) {
      showToast(e.message, 'error');
      if (/no longer|not found|declined|another mechanic/i.test(e.message)) drop(job._id);
    } finally {
      setBusyId(null);
    }
  };

  const markers = useMemo(() => [
    ...(position ? [{ id: 'me', type: 'mechanic', position, label: t('You') }] : []),
    ...jobs.map((j) => ({ id: j._id, type: 'job', position: j.coordinates, label: pkr(j.customerOffer) })),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [jobs, position]);
  const fit = useMemo(() => markers.map((m) => m.position), [markers]);
  const approved = profile?.verificationStatus === 'approved';

  return (
    <div className="jobs-feed">
      <PhoneVerify compact title={t('Confirm your number to send offers')} reason={t('Customers need to reach you. We’ll text a code to')} />
      <header className="jobs-feed__head">
        <div>
          <h1>{t('Requests near you')}</h1>
          <p>{online ? t('Take the customer’s price or send your own. The customer picks one offer.') : t('Go online to start getting requests.')}</p>
        </div>
        <div className="jobs-feed__controls">
          <label className="jobs-feed__radius">
            <span>{t('Within')}</span>
            <select value={radius} onChange={(e) => setRadius(Number(e.target.value))} disabled={!online}>
              {[5, 10, 25, 50].map((r) => <option key={r} value={r}>{t('{km} km', { km: r })}</option>)}
            </select>
          </label>
          <button type="button" className={`online-toggle ${online ? 'is-on' : ''}`} onClick={toggleOnline} aria-pressed={online}>
            <Power size={16} /> {online ? t('Online') : t('Offline')}
          </button>
        </div>
      </header>

      {activeJob && (
        <Link to={`/mechanic/job/${activeJob._id}`} className="jobs-feed__active">
          {t('You have a job in progress: {job}. Open it', { job: issueText(t, activeJob.issue) })}
        </Link>
      )}
      {online && !inHours(profile?.availability) && <div className="jobs-feed__notice">{t('It’s outside your working hours, so you won’t get alerts. You can still take requests from this list.')} <Link to="/mechanic/profile">{t('Change working hours')}</Link></div>}
      <PauseNotice mechanic onPause={setPaused} />
      <FreeRepairs busyWithJob={!!activeJob} />
      {profile && !approved && (
        <div className="jobs-feed__notice">{t('Your profile is waiting for admin approval. You can see requests but can’t send offers yet.')}</div>
      )}
      {online && denied && !fallback && (
        <div className="jobs-feed__notice">{t('Allow location access so customers can see how far away you are.')}</div>
      )}

      <div className="jobs-feed__body">
        <section className="jobs-feed__list" aria-live="polite">
          {!online ? (
            <div className="jobs-feed__empty">
              <Power size={36} />
              <h2>{t('You’re offline')}</h2>
              <p>{t('Go online to see requests from drivers near you.')}</p>
              <button type="button" className="req__accept" onClick={toggleOnline}>{t('Go online')}</button>
            </div>
          ) : loading ? (
            <div className="jobs-feed__empty"><Loader2 className="spin" size={28} /> {t('Looking for requests…')}</div>
          ) : loadError ? (
            <div className="jobs-feed__empty"><p>{t(loadError)}</p><button type="button" className="req__accept" onClick={load}>{t('Try again')}</button></div>
          ) : jobs.length === 0 ? (
            <div className="jobs-feed__empty">
              <div className="jobs-feed__pulse" />
              <h2>{t('No requests right now')}</h2>
              <p>{t('New requests within {km} km pop up here instantly.', { km: radius })}</p>
            </div>
          ) : (
            <ul className="jobs-feed__cards">
              <AnimatePresence initial={false}>
                {jobs.map((job) => (
                  <JobCard
                    key={job._id}
                    job={job}
                    selected={String(selectedId) === String(job._id)}
                    onSelect={(j) => setSelectedId(j._id)}
                    onOffer={makeOffer}
                    busy={busyId === job._id || !approved || !!activeJob || !!paused}
                  />
                ))}
              </AnimatePresence>
            </ul>
          )}
        </section>

        <div className="jobs-feed__map">
          <button type="button" className={`jobs-feed__heat ${demand ? 'is-on' : ''}`} onClick={toggleDemand} aria-pressed={!!demand}>
            <Flame size={16} /> {demand ? t('Busy areas: {n} requests in {days} days', { n: demand.total, days: demand.days }) : t('Show busy areas')}
          </button>
          {demand && demand.peak && <p className="jobs-feed__peak">{t('Busiest times: {times}', { times: demand.peak })}</p>}
          <LiveMap
            center={position || [33.6844, 73.0479]}
            centerKey={0}
            markers={markers}
            fit={selectedId
              ? [jobs.find((j) => String(j._id) === String(selectedId))?.coordinates, position].filter(Boolean)
              : demand ? [...demand.cells.slice(0, 40).map((c) => c.position), position].filter(Boolean) : fit}
            onMarkerClick={(m) => m.type === 'job' && setSelectedId(m.id)}
            layers={demand && demand.cells.map((c) => (
              <Circle
                key={c.position.join(',')}
                center={c.position}
                radius={550}
                pathOptions={{ stroke: false, fillColor: '#f2b705', fillOpacity: Math.min(0.65, 0.12 + (c.count / demand.max) * 0.5) }}
              />
            ))}
          />
        </div>
      </div>
    </div>
  );
};

export default MechanicJobsPage;
