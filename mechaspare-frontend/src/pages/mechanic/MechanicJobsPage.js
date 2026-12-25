// src/pages/mechanic/MechanicJobsPage.js
//
// Live feed of nearby requests. For each one the mechanic can take the
// customer's price or offer their own; the customer picks between offers.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { Loader2, Power, Flame } from 'lucide-react';
import { Circle } from 'react-leaflet';
import api from '../../services/apiService';
import LiveMap from '../../components/Map/LiveMap';
import useMechanicLocation from '../../hooks/useMechanicLocation';
import { bookingService, pkr } from '../../services/bookingService';
import useNearbyJobs from '../../hooks/useNearbyJobs';
import { useT } from '../../i18n';
import { issueText } from '../../i18n/issue';
import { useToast } from '../../contexts/ToastContext';
import { useMechanicStore } from '../../stores/mechanicStore';
import PhoneVerify from '../../components/Auth/PhoneVerify';
import { untilOf } from '../../components/Booking/OfferTimer';
import JobCard from '../../components/Booking/JobCard';
import { SelfieNotice } from '../../components/Mechanic/SelfieCheck';
import { FreeRepairs, PauseNotice } from '../../components/Booking/JobRules';
import './MechanicJobsPage.scss';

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

const MechanicJobsPage = () => {
  const navigate = useNavigate();
  const t = useT();
  const { showToast } = useToast();
  const { profile, online, setOnline, load: loadProfile } = useMechanicStore();
  const [radius, setRadius] = useState(25);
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

  const fallback = useMemo(() => {
    const c = profile?.user?.location?.coordinates;
    return Array.isArray(c) && c.length === 2 ? c.map(Number) : null;
  }, [profile]);
  const { position, denied } = useMechanicLocation(online, { minSeconds: 45, minMetres: 100, fallback });

  useEffect(() => {
    loadProfile();
    bookingService.activeJob().then(setActiveJob).catch(() => {});
  }, [loadProfile]);

  const openJob = useCallback((id) => navigate(`/mechanic/job/${id}`), [navigate]);
  const { jobs, loading, loadError, load, patch, drop } = useNearbyJobs(online, radius, { onBooked: openJob });

  const toggleOnline = async () => {
    const next = !online;
    try {
      await setOnline(next);
      showToast(next ? "You're online. New requests nearby will appear here." : "You're offline. You won't get new requests.", 'info');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const makeOffer = async (job, amount, eta) => {
    setBusyId(job._id);
    try {
      const res = await bookingService.makeOffer(job._id, amount, eta);
      if (res.booked) { navigate(`/mechanic/job/${job._id}`); return; }
      patch(job._id, { myBid: amount, myBidStatus: 'pending', myCounter: null, until: untilOf(res.offer?.secondsLeft) });
      showToast(res.message || 'Offer sent', 'success');
    } catch (e) {
      showToast(e.message, 'error');
      if (/no longer|not found|declined|another mechanic/i.test(e.message)) drop(job._id);
    } finally {
      setBusyId(null);
    }
  };

  const skip = async (job) => {
    drop(job._id);
    try { await bookingService.skipJob(job._id); } catch (e) { showToast(e.message, 'error'); load(); }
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
              {[3, 5, 10, 25, 50].map((r) => <option key={r} value={r}>{t('{km} km', { km: r })}</option>)}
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
      {approved && <SelfieNotice className="jobs-feed__notice" />}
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
                    onSkip={skip}
                    onExpire={(j) => patch(j._id, { myBidStatus: 'expired', myCounter: null, until: null })}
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
