// src/pages/mechanic/MechanicActiveJobPage.js
//
// The mechanic's screen for a booked job: route to the customer, live
// location sharing, one big button for the next step, parts on top of the
// agreed price, chat / call, and payment status at the end.

import React, { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { MessageCircle, Navigation, MapPin, Car, Wrench, Loader2, CheckCircle2, Flag, Share2, TriangleAlert } from 'lucide-react';
import LiveMap from '../../components/Map/LiveMap';
import NavigationMap from '../../components/Map/NavigationMap';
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
import CancelJob from '../../components/Booking/CancelJob';
import { AskExtra, NobodyHere } from '../../components/Booking/JobRules';
import Emergency from '../../components/Booking/Emergency';
import TagPicker, { fitting } from '../../components/Booking/TagPicker';
import { VoicePlayer } from '../../components/Booking/VoiceNote';
import ReportProblem from '../../components/UI/ReportProblem';
import { FOR_CUSTOMER } from '../../config/ratingTags';
import { CHANGED, fuelLabel, placeLabel, vehicleTypeLabel } from '../../config/requests';
import { shareWithScreenOff, stopSharing } from '../../native';
import { useT } from '../../i18n';
import { issueText } from '../../i18n/issue';

// Mechanics rate customers too, so other mechanics know who they're working for.
const RateCustomer = ({ jobId, firstName, already }) => {
  const t = useT();
  const [stars, setStars] = React.useState(0);
  const [comment, setComment] = React.useState('');
  const [tags, setTags] = React.useState([]);
  const [done, setDone] = React.useState(!!already);
  const [err, setErr] = React.useState('');
  if (done) return <p className="mjob__rated">{t('Thanks for rating {name}.', { name: firstName })}</p>;
  const send = async () => {
    try { await api.post(`/mechanics/jobs/${jobId}/rate-customer`, { rating: stars, comment: comment.trim() || undefined, tags: fitting(FOR_CUSTOMER, stars, tags) }); setDone(true); }
    catch (e) { setErr(e.message || 'Could not save your rating'); }
  };
  return (
    <div className="mjob__rate">
      <strong>{t('How was {name} as a customer?', { name: firstName })}</strong>
      <div className="mjob__stars" role="radiogroup" aria-label={t('Rating')}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={t(n > 1 ? '{n} stars' : '{n} star', { n })} className={n <= stars ? 'is-on' : ''} onClick={() => setStars(n)}>★</button>
        ))}
      </div>
      <TagPicker lists={FOR_CUSTOMER} stars={stars} value={tags} onChange={setTags} />
      <input maxLength={300} placeholder={t('Anything other mechanics should know? (optional)')} value={comment} onChange={(e) => setComment(e.target.value)} />
      <button type="button" className="book__raise-btn" disabled={!stars} onClick={send}>{t('Send rating')}</button>
      {err && <p className="mjob__err" role="alert">{t(err)}</p>}
    </div>
  );
};

// Photos of the car before and after, for the customer and in case of a dispute.
const WorkPhotos = ({ jobId, status, photos, onSaved }) => {
  const t = useT();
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
          <strong>{t('Before the work')}</strong>
          {done ? <div className="photo-strip">{before.map((u) => <img key={u} src={resolveAssetUrl(u)} alt={t('Before the work')} />)}</div>
            : <PhotoPicker kind="job-photo" alt={t('Before the work')} addLabel={t('Add photo')} value={before} onChange={(l) => save('before', l)} />}
        </div>
      )}
      {status !== 'arrived' && (
        <div>
          <strong>{t('After the work')}</strong>
          <PhotoPicker kind="job-photo" alt={t('After the work')} addLabel={t('Add photo')} value={photos?.after || []} onChange={(l) => save('after', l)} canRemove={!done} />
        </div>
      )}
      <p>{t('The customer sees these. They also protect you if there’s a complaint.')}</p>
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
// The customer drives to them, so there's no trip.
const AT_WORKSHOP = { assigned: { status: 'arrived', label: 'The customer is here' }, accepted: { status: 'arrived', label: 'The customer is here' } };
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
  const { job, error, refresh } = useLiveJob(jobId, { trackMechanic: false });
  const [busy, setBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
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
  const towing = status === 'in_progress' && !!job?.tow?.destination; // with the car on the truck
  const { position, denied, live: hasGps } = useMechanicLocation(live, status === 'on_the_way' || towing
    ? { minSeconds: 5, minMetres: 25, fallback: savedPos }
    : { minSeconds: 30, minMetres: 80, fallback: savedPos });

  const target = job?.location?.coordinates;
  const atWorkshop = job?.place === 'workshop';
  const nextStep = (atWorkshop && AT_WORKSHOP[status]) || NEXT[status];
  const driving = !atWorkshop && ['accepted', 'assigned', 'on_the_way'].includes(status);
  const changed = ['accepted', 'assigned'].includes(status) && job?.change?.at ? job.change : null; // the customer changed the job

  // In the Android app, sharing goes on while the screen is off or another app is open.
  const shareNow = status === 'on_the_way' && hasGps;
  React.useEffect(() => {
    if (shareNow) shareWithScreenOff({ title: t('MechaSpare is sharing your location'), text: t('Your customer can see you coming. It stops when you arrive.') });
    else if (status && status !== 'on_the_way') stopSharing();
  }, [shareNow, status]); // eslint-disable-line react-hooks/exhaustive-deps

  const agreed = job?.pricing?.finalPrice ?? job?.pricing?.customerOffer ?? 0;
  const customerName = job?.customer?.name || 'Customer';
  const firstName = customerName.split(' ')[0];

  const markers = useMemo(() => {
    if (!job) return [];
    return [
      { id: 'customer', type: 'customer', position: job.location.coordinates },
      ...(position ? [{ id: 'me', type: 'mechanic', position, label: t('You') }] : []),
      ...(job.tow?.destination ? [{ id: 'tow', type: 'job', position: job.tow.destination.coordinates, label: t('Drop-off') }] : []),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job, position]);
  const fit = useMemo(() => markers.map((m) => m.position), [markers]);
  const others = useMemo(() => markers.filter((m) => m.id !== 'me'), [markers]);

  const advance = async () => {
    const next = nextStep;
    if (!next) return;
    if (next.status === 'completed' && !window.confirm(agreed > 0 ? t('Mark the job done? {name} will be asked to pay {price}.', { name: firstName, price: pkr(agreed) }) : t('Mark the free repair done?'))) return;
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

  const agree = async () => {
    setBusy(true);
    try { await bookingService.agreeChange(jobId, changed.at); } catch (e) { showToast(e.message, 'error'); }
    await refresh();
    setBusy(false);
  };

  const share = async () => {
    try {
      const url = await bookingService.shareJob(jobId);
      if (navigator.share) await navigator.share({ title: t('My MechaSpare job'), text: t('Follow my job on the map:'), url }).catch(() => {});
      else { await navigator.clipboard.writeText(url); showToast('Link copied. Anyone with it can follow this job until an hour after it ends.', 'success'); }
    } catch (e) { showToast(e.message, 'error'); }
  };

  const cancel = async (reason) => {
    try {
      const { warning } = await bookingService.cancel(jobId, reason);
      setCancelOpen(false);
      if (warning) showToast(warning, 'info');
      refresh();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  if (error && !job) return <div className="mjob mjob--center"><p>{t(error)}</p><Link to="/mechanic/jobs">{t('Back to requests')}</Link></div>;
  if (!job) return <div className="mjob mjob--center"><Loader2 className="spin" size={28} /> {t('Loading job…')}</div>;

  const next = nextStep;
  const directions = (to) => `https://www.google.com/maps/dir/?api=1&destination=${to[0]},${to[1]}&travelmode=driving`;
  const towTo = job.tow?.destination;
  const isPaid = job.payment?.status === 'paid';
  // On the way it comes first, so it's right under the map.
  const nextButton = next && (
    <button type="button" className="book__cta mjob__next" onClick={advance} disabled={busy || !!changed || (status === 'arrived' && code.length !== 4)}>
      {busy ? <Loader2 className="spin" size={20} /> : t(next.label)}
    </button>
  );

  return (
    <div className="mjob">
      {changed && (
        <section className="rule rule--stack is-now mjob__changed" role="alert">
          <h2><TriangleAlert size={19} aria-hidden="true" /> {t('The customer changed the job')}</h2>
          <p>{t('Changed: {what}. Look at the details below. If you can’t do it, cancel the job; it won’t count against you.', { what: (changed.what || []).map((w) => t(CHANGED[w])).join(`${t(',')} `) })}</p>
          <button type="button" className="rule__yes" onClick={agree} disabled={busy}>{t('I agree to the change')}</button>
        </section>
      )}
      <div className={`mjob__map ${driving || towing ? 'is-driving' : ''}`}>
        {driving || towing
          ? <NavigationMap key={towing ? 'tow' : 'go'} position={position} target={towing ? job.tow.destination.coordinates : target} live={hasGps} markers={others} dropOff={towing} />
          : <LiveMap center={target} centerKey={0} markers={markers} fit={fit} />}
      </div>

      <section className="mjob__panel">
        <h1>{t(atWorkshop && ['accepted', 'assigned'].includes(status) ? 'The customer is coming to you' : TITLES[status] || 'Job')}</h1>
        {driving && nextButton}
        {denied && live && <p className="mjob__warn">{t('Location is blocked, so the map can’t guide you and the customer can’t see you moving. Allow location access for MechaSpare.')}</p>}

        <div className="trip-mech">
          <span className="offer__avatar">{firstName.slice(0, 1)}</span>
          <div className="trip-mech__who">
            <strong>{customerName}</strong>
            <span className="offer__meta"><span>{job.isEmergency ? t('Roadside help') : t('Service visit')}</span></span>
          </div>
          <div className="trip-mech__actions">
            {!['completed', 'cancelled'].includes(status) && <JobCall serviceId={jobId} otherName={firstName} className="trip-icon-btn" iconOnly onChat={() => { setChatOpen(true); setUnread(0); }} />}
            {live && (
              <button type="button" className="trip-icon-btn" onClick={() => { setChatOpen(true); setUnread(0); }} aria-label={t('Chat with {name}', { name: firstName })}>
                <MessageCircle size={18} />
                {unread > 0 && <span className="trip-icon-btn__badge">{unread}</span>}
              </button>
            )}
          </div>
        </div>

        <dl className="trip-facts">
          <div><dt>{job.notes?.startsWith('Parts:') || job.extras?.some((e) => e.status === 'approved') ? t('Total with extra costs') : t('Agreed price')}</dt><dd className="trip-facts__price">{job.guaranteeOf && !agreed ? t('Free repair') : pkr(agreed)}</dd></div>
          <div><dt><Wrench size={14} /> {t('Problem')}</dt><dd>{issueText(t, job.issue)}</dd></div>
          <div><dt><Car size={14} /> {t('Car')}</dt><dd>{job.vehicle.make} {job.vehicle.model} {job.vehicle.year} ({[t(vehicleTypeLabel(job.vehicle.type || 'car')), job.vehicle.fuel && t(fuelLabel(job.vehicle.fuel))].filter(Boolean).join(`${t(',')} `)})</dd></div>
          <div><dt><MapPin size={14} /> {t('Location')}</dt><dd>{job.location.address || t('Pinned location')}</dd></div>
          {job.landmark && <div><dt>{t('Landmark')}</dt><dd>{job.landmark}</dd></div>}
          {job.place && job.place !== 'roadside' && <div><dt>{t('Where')}</dt><dd>{t(placeLabel(job.place))}</dd></div>}
          {towTo && <div><dt><Flag size={14} /> {t('Take the car to')}</dt><dd>{towTo.address || t('Pinned location')}</dd></div>}
        </dl>

        <VoicePlayer url={job.voiceNote} />
        {live && job.images?.length > 0 && (
          <div className="photo-strip">
            {job.images.map((u) => <a key={u} href={resolveAssetUrl(u)} target="_blank" rel="noreferrer"><img src={resolveAssetUrl(u)} alt={t('Problem')} /></a>)}
          </div>
        )}

        {driving && (
          <a className="mjob__nav" href={directions(target)} target="_blank" rel="noreferrer"><Navigation size={18} /> {t('Open directions in Google Maps')}</a>
        )}
        {towTo && ['arrived', 'in_progress'].includes(status) && (
          <a className="mjob__nav" href={directions(towTo.coordinates)} target="_blank" rel="noreferrer"><Navigation size={18} /> {t('Directions to the drop-off')}</a>
        )}

        {['arrived', 'in_progress', 'completed'].includes(status) && <WorkPhotos jobId={jobId} status={status} photos={job.photos} onSaved={refresh} />}

        {['arrived', 'in_progress'].includes(status) && !isPaid && <AskExtra job={job} name={firstName} onDone={refresh} />}

        {status === 'arrived' && (
          <label className="code-entry">
            <span>{t('Start code')}</span>
            <input inputMode="numeric" autoComplete="off" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} />
            <small>{t('Ask {name} for the 4 numbers on their screen.', { name: firstName })}</small>
          </label>
        )}

        {!driving && nextButton}

        {status === 'completed' && (
          job.guaranteeOf && !agreed ? <div className="trip-done"><CheckCircle2 size={22} /> <span>{t('Free repair done. Thanks for putting it right.')}</span></div> : isPaid ? (
            <div className="trip-done"><CheckCircle2 size={22} /> <span>{t(job.payment.tip ? 'Paid {price} by {method}, plus a {tip} tip for you. Nice work!' : 'Paid {price} by {method}. Nice work!', { price: pkr(job.payment.amount || agreed), method: t(job.payment.method), tip: pkr(job.payment.tip) })}</span></div>
          ) : (
            <div className="mjob__collect">{t('Collect {price} from {name}, or wait for them to pay in the app.', { price: pkr(agreed), name: firstName })}</div>
          )
        )}

        {status === 'completed' && <RateCustomer jobId={jobId} firstName={firstName} already={job.rating?.mechanicRating} />}

        {['completed', 'cancelled'].includes(status) && <Link to="/mechanic/jobs" className="book__raise-btn mjob__back">{t('Back to requests')}</Link>}

        {status === 'arrived' && !job.guaranteeOf && <NobodyHere job={job} name={firstName} onDone={refresh} />}
        {live && <div className="trip-safety mjob__sos"><button type="button" onClick={share}><Share2 size={16} aria-hidden="true" /> {t('Share my job')}</button><Emergency job={job} /></div>}
        {['arrived', 'in_progress', 'completed'].includes(status) && <ReportProblem kind="mechanic" refId={jobId} label={t('Report a problem')} />}
        {['assigned', 'accepted', 'on_the_way', 'arrived'].includes(status) && (
          <button type="button" className="trip-cancel" onClick={() => setCancelOpen(true)}>{t('Cancel job')}</button>
        )}
      </section>

      <CancelJob job={job} name={firstName} mechanic open={cancelOpen} onClose={() => setCancelOpen(false)} onCancel={cancel} />
      <JobChat
        serviceId={jobId}
        selfId={user?.id || user?._id}
        role="mechanic"
        otherName={firstName}
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        onUnread={setUnread}
      />
    </div>
  );
};

export default MechanicActiveJobPage;
