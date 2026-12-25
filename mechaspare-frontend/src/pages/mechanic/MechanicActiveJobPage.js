// src/pages/mechanic/MechanicActiveJobPage.js
//
// The mechanic's screen for a booked job: route to the customer, live
// location sharing, one big button for the next step, parts on top of the
// agreed price, chat / call, and payment status at the end.

import React, { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { MessageCircle, Navigation, MapPin, Car, Wrench, Loader2, CheckCircle2, Flag } from 'lucide-react';
import LiveMap from '../../components/Map/LiveMap';
import JobChat from '../../components/Booking/JobChat';
import useLiveJob from '../../hooks/useLiveJob';
import useMechanicLocation from '../../hooks/useMechanicLocation';
import useAuth from '../../hooks/useAuth';
import { resolveAssetUrl } from '../../services/sparePartsService';
import { bookingService, pkr } from '../../services/bookingService';
import { useToast } from '../../contexts/ToastContext';
import '../RequestServicePage.scss';
import '../TrackingPage.scss';
import './MechanicActiveJobPage.scss';
import api from '../../services/apiService';
import PhotoPicker from '../../components/Booking/PhotoPicker';
import JobCall from '../../components/Booking/JobCall';
import { AskExtra, cancelQuestion } from '../../components/Booking/JobRules';
import { useT } from '../../i18n';

// Mechanics rate customers too, so other mechanics know who they're working for.
const RateCustomer = ({ jobId, firstName, already }) => {
  const [stars, setStars] = React.useState(0);
  const [comment, setComment] = React.useState('');
  const [done, setDone] = React.useState(!!already);
  const [err, setErr] = React.useState('');
  if (done) return <p className="mjob__rated">Thanks for rating {firstName}.</p>;
  const send = async () => {
    try { await api.post(`/mechanics/jobs/${jobId}/rate-customer`, { rating: stars, comment: comment.trim() || undefined }); setDone(true); }
    catch (e) { setErr(e.message || 'Could not save your rating'); }
  };
  return (
    <div className="mjob__rate">
      <strong>How was {firstName} as a customer?</strong>
      <div className="mjob__stars" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} className={n <= stars ? 'is-on' : ''} onClick={() => setStars(n)}>★</button>
        ))}
      </div>
      <input maxLength={300} placeholder="Anything other mechanics should know? (optional)" value={comment} onChange={(e) => setComment(e.target.value)} />
      <button type="button" className="book__raise-btn" disabled={!stars} onClick={send}>Send rating</button>
      {err && <p className="mjob__err" role="alert">{err}</p>}
    </div>
  );
};

// Photos of the car before and after, for the customer and in case of a dispute.
const WorkPhotos = ({ jobId, status, photos, onSaved }) => {
  const { showToast } = useToast();
  const save = async (field, list) => {
    try { await bookingService.savePhotos(jobId, { [field]: list }); await onSaved(); } catch (e) { showToast(e.message, 'error'); }
  };
  const done = status === 'completed';
  const before = photos?.before || [];
  return (
    <div className="mjob__photos">
      {(!done || before.length > 0) && (
        <div>
          <strong>Before the work</strong>
          {done ? <div className="photo-strip">{before.map((u) => <img key={u} src={resolveAssetUrl(u)} alt="Before the work" />)}</div>
            : <PhotoPicker kind="job-photo" alt="Before the work" addLabel="Add photo" value={before} onChange={(l) => save('before', l)} />}
        </div>
      )}
      {status !== 'arrived' && (
        <div>
          <strong>After the work</strong>
          <PhotoPicker kind="job-photo" alt="After the work" addLabel="Add photo" value={photos?.after || []} onChange={(l) => save('after', l)} canRemove={!done} />
        </div>
      )}
      <p>The customer sees these. They also protect you if there’s a complaint.</p>
    </div>
  );
};

const NEXT = {
  assigned: { status: 'on_the_way', label: 'Start driving to the customer' },
  accepted: { status: 'on_the_way', label: 'Start driving to the customer' },
  on_the_way: { status: 'arrived', label: "I've arrived" },
  arrived: { status: 'in_progress', label: 'Start work' },
  in_progress: { status: 'completed', label: 'Mark job done' },
};
const TITLES = {
  assigned: 'New job booked',
  accepted: 'Job booked',
  on_the_way: 'Driving to the customer',
  arrived: 'You’ve arrived',
  in_progress: 'Working on the car',
  completed: 'Job done',
  cancelled: 'This job was cancelled',
};

const MechanicActiveJobPage = () => {
  const { jobId } = useParams();
  const { user } = useAuth();
  const { showToast } = useToast();
  const { job, error, refresh, route, setRoute } = useLiveJob(jobId, { trackMechanic: false });
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const t = useT();
  const [chatOpen, setChatOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  const status = job?.status;
  const live = ['assigned', 'accepted', 'on_the_way', 'arrived', 'in_progress'].includes(status);
  // Last saved position, used until (or instead of) live GPS.
  const [savedPos, setSavedPos] = useState(null);
  React.useEffect(() => {
    bookingService.getProfile().then((p) => {
      const c = p?.user?.location?.coordinates;
      if (Array.isArray(c) && c.length === 2) setSavedPos(c.map(Number));
    }).catch(() => {});
  }, []);
  // Share position often while driving, rarely otherwise.
  const { position, denied } = useMechanicLocation(live, status === 'on_the_way'
    ? { minSeconds: 5, minMetres: 25, fallback: savedPos }
    : { minSeconds: 30, minMetres: 80, fallback: savedPos });

  const target = job?.location?.coordinates;
  React.useEffect(() => {
    if (!position || !target || !['accepted', 'assigned', 'on_the_way'].includes(status)) return;
    bookingService.route(position, target).then(setRoute).catch(() => {});
    // Re-route roughly every 100 m of movement.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, target && target.join(','), position && position.map((n) => n.toFixed(3)).join(',')]);

  const agreed = job?.pricing?.finalPrice ?? job?.pricing?.customerOffer ?? 0;
  const customerName = job?.customer?.name || 'Customer';
  const firstName = customerName.split(' ')[0];

  const markers = useMemo(() => {
    if (!job) return [];
    return [
      { id: 'customer', type: 'customer', position: job.location.coordinates },
      ...(position ? [{ id: 'me', type: 'mechanic', position, label: 'You' }] : []),
      ...(job.tow?.destination ? [{ id: 'tow', type: 'job', position: job.tow.destination.coordinates, label: 'Drop-off' }] : []),
    ];
  }, [job, position]);
  const fit = useMemo(() => markers.map((m) => m.position), [markers]);

  const advance = async () => {
    const next = NEXT[status];
    if (!next) return;
    if (next.status === 'completed' && !window.confirm(agreed > 0 ? `Mark the job done? ${firstName} will be asked to pay ${pkr(agreed)}.` : 'Mark the free repair done?')) return;
    setBusy(true);
    try {
      await bookingService.setStatus(jobId, next.status, next.status === 'in_progress' ? { code } : {});
      setCode('');
      await refresh();
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    if (!window.confirm(cancelQuestion(t, job, { mechanic: true }))) return;
    try {
      const { warning } = await bookingService.cancel(jobId, 'Cancelled by mechanic');
      if (warning) showToast(warning, 'info');
      refresh();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  if (error && !job) return <div className="mjob mjob--center"><p>{error}</p><Link to="/mechanic/jobs">Back to requests</Link></div>;
  if (!job) return <div className="mjob mjob--center"><Loader2 className="spin" size={28} /> Loading job…</div>;

  const next = NEXT[status];
  const directions = (to) => `https://www.google.com/maps/dir/?api=1&destination=${to[0]},${to[1]}&travelmode=driving`;
  const towTo = job.tow?.destination;
  const isPaid = job.payment?.status === 'paid';

  return (
    <div className="mjob">
      <div className="mjob__map">
        <LiveMap center={target} centerKey={0} markers={markers} route={route?.path} fit={fit} />
        {route && ['accepted', 'assigned', 'on_the_way'].includes(status) && (
          <div className="mjob__eta"><strong>{route.durationMin} min</strong> <span>{route.distanceKm} km</span></div>
        )}
      </div>

      <section className="mjob__panel">
        <h1>{TITLES[status] || 'Job'}</h1>
        {denied && live && <p className="mjob__warn">Location is blocked, so the customer can’t see you moving. Allow location access in your browser.</p>}

        <div className="trip-mech">
          <span className="offer__avatar">{firstName.slice(0, 1)}</span>
          <div className="trip-mech__who">
            <strong>{customerName}</strong>
            <span className="offer__meta"><span>{job.isEmergency ? 'Roadside help' : 'Service visit'}</span></span>
          </div>
          <div className="trip-mech__actions">
            {!['completed', 'cancelled'].includes(status) && <JobCall serviceId={jobId} otherName={firstName} className="trip-icon-btn" iconOnly onChat={() => { setChatOpen(true); setUnread(0); }} />}
            {live && (
              <button type="button" className="trip-icon-btn" onClick={() => { setChatOpen(true); setUnread(0); }} aria-label={`Chat with ${firstName}`}>
                <MessageCircle size={18} />
                {unread > 0 && <span className="trip-icon-btn__badge">{unread}</span>}
              </button>
            )}
          </div>
        </div>

        <dl className="trip-facts">
          <div><dt>{job.notes?.startsWith('Parts:') || job.extras?.some((e) => e.status === 'approved') ? 'Total with extra costs' : 'Agreed price'}</dt><dd className="trip-facts__price">{job.guaranteeOf && !agreed ? 'Free repair' : pkr(agreed)}</dd></div>
          <div><dt><Wrench size={14} /> Problem</dt><dd>{job.issue}</dd></div>
          <div><dt><Car size={14} /> Car</dt><dd>{job.vehicle.make} {job.vehicle.model} {job.vehicle.year}</dd></div>
          <div><dt><MapPin size={14} /> Location</dt><dd>{job.location.address || 'Pinned location'}</dd></div>
          {towTo && <div><dt><Flag size={14} /> Take the car to</dt><dd>{towTo.address || 'Pinned location'}</dd></div>}
        </dl>

        {['accepted', 'assigned', 'on_the_way'].includes(status) && (
          <a className="mjob__nav" href={directions(target)} target="_blank" rel="noreferrer"><Navigation size={18} /> Open directions in Google Maps</a>
        )}
        {towTo && ['arrived', 'in_progress'].includes(status) && (
          <a className="mjob__nav" href={directions(towTo.coordinates)} target="_blank" rel="noreferrer"><Navigation size={18} /> Directions to the drop-off</a>
        )}

        {['arrived', 'in_progress', 'completed'].includes(status) && <WorkPhotos jobId={jobId} status={status} photos={job.photos} onSaved={refresh} />}

        {['arrived', 'in_progress'].includes(status) && !isPaid && <AskExtra job={job} name={firstName} onDone={refresh} />}

        {status === 'arrived' && (
          <label className="code-entry">
            <span>Start code</span>
            <input inputMode="numeric" autoComplete="off" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} />
            <small>Ask {firstName} for the 4 numbers on their screen.</small>
          </label>
        )}

        {next && (
          <button type="button" className="book__cta mjob__next" onClick={advance} disabled={busy || (status === 'arrived' && code.length !== 4)}>
            {busy ? <Loader2 className="spin" size={20} /> : next.label}
          </button>
        )}

        {status === 'completed' && (
          job.guaranteeOf && !agreed ? <div className="trip-done"><CheckCircle2 size={22} /> <span>Free repair done. Thanks for putting it right.</span></div> : isPaid ? (
            <div className="trip-done"><CheckCircle2 size={22} /> <span>Paid {pkr(job.payment.amount || agreed)} by {job.payment.method}{job.payment.tip ? `, plus a ${pkr(job.payment.tip)} tip for you` : ''}. Nice work!</span></div>
          ) : (
            <div className="mjob__collect">Collect <strong>{pkr(agreed)}</strong> from {firstName}, or wait for them to pay in the app.</div>
          )
        )}

        {status === 'completed' && <RateCustomer jobId={jobId} firstName={firstName} already={job.rating?.mechanicRating} />}

        {['completed', 'cancelled'].includes(status) && <Link to="/mechanic/jobs" className="book__raise-btn mjob__back">Back to requests</Link>}

        {['assigned', 'accepted', 'on_the_way', 'arrived'].includes(status) && (
          <button type="button" className="trip-cancel" onClick={cancel}>Cancel job</button>
        )}
      </section>

      <JobChat
        serviceId={jobId}
        selfId={user?.id || user?._id}
        role="mechanic"
        otherName={firstName}
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        onUnread={() => setUnread((n) => n + 1)}
      />
    </div>
  );
};

export default MechanicActiveJobPage;
