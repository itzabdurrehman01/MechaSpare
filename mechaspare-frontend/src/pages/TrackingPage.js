// src/pages/TrackingPage.js
// Customer view of a booked job: live mechanic position, route and ETA,
// status, call / chat, cancel, then pay and rate when the job is done.

import React, { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams, Link } from 'react-router-dom';
import { BadgeCheck, MessageCircle, Star, MapPin, Car, Loader2, CheckCircle2, Wrench, Heart, CalendarClock, Share2, Flag, Navigation, Pencil } from 'lucide-react';
import { customerService } from '../services/customerService';
import ReportProblem from '../components/UI/ReportProblem';
import ReceiptButton from '../components/UI/ReceiptButton';
import MechanicProfileModal from '../components/Mechanic/MechanicProfileModal';
import JobPhotos from '../components/Booking/JobPhotos';
import JobCall from '../components/Booking/JobCall';
import Emergency from '../components/Booking/Emergency';
import CancelJob from '../components/Booking/CancelJob';
import EditRequest, { canEdit } from '../components/Booking/EditRequest';
import { VoicePlayer } from '../components/Booking/VoiceNote';
import { CHANGED, PROBLEMS, placeLabel, vehicleTypeLabel } from '../config/requests';
import { ExtraCosts, Guarantee, StartCode } from '../components/Booking/JobRules';
import { useT } from '../i18n';
import { resolveAssetUrl } from '../services/sparePartsService';
import '../components/Booking/Booking.scss';
import LiveMap from '../components/Map/LiveMap';
import JobChat from '../components/Booking/JobChat';
import PaymentModal from '../components/ServiceCompletion/PaymentModal';
import RatingModal from '../components/ServiceCompletion/RatingModal';
import useLiveJob from '../hooks/useLiveJob';
import useAuth from '../hooks/useAuth';
import { bookingService, pkr } from '../services/bookingService';
import { mechanicService } from '../services/mechanicService';
import { useToast } from '../contexts/ToastContext';
import './RequestServicePage.scss';
import './TrackingPage.scss';

const STEPS = [
  { status: 'accepted', label: 'Booked' },
  { status: 'on_the_way', label: 'On the way' },
  { status: 'arrived', label: 'Arrived' },
  { status: 'in_progress', label: 'Working' },
  { status: 'completed', label: 'Done' },
];
const stepIndex = (status) => Math.max(0, STEPS.findIndex((s) => s.status === (status === 'assigned' ? 'accepted' : status)));
const initials = (name = '') => name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
const SHEET_PADDING = () => (window.innerWidth > 860 ? { topLeft: [470, 80], bottomRight: [70, 70] } : { topLeft: [50, 50], bottomRight: [50, 60] });

const TrackingPage = () => {
  const { serviceId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const t = useT();
  const { job, error, refresh, mechanicPos, route } = useLiveJob(serviceId);
  const [chatOpen, setChatOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [payOpen, setPayOpen] = useState(false);
  const [rateOpen, setRateOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [sending, setSending] = useState(false);
  const [isFav, setIsFav] = useState(null);

  const mech = job?.mechanic;
  const mechName = mech?.user?.name || 'Your mechanic';
  const firstName = mechName.split(' ')[0];
  const price = job?.pricing?.finalPrice ?? job?.pricing?.customerOffer;
  const mechId = mech?._id;
  useEffect(() => {
    if (!mechId || user?.role !== 'customer') return;
    customerService.favorites().then((f) => setIsFav(f.some((m) => String(m._id) === String(mechId)))).catch(() => {});
  }, [mechId, user]);
  const shareTrip = async () => {
    try {
      const url = await bookingService.shareJob(serviceId);
      if (navigator.share) {
        await navigator.share({ title: 'My MechaSpare trip', text: 'Follow my mechanic on the map:', url }).catch(() => {});
      } else {
        await navigator.clipboard.writeText(url);
        showToast('Link copied. Anyone with it can follow this job until an hour after it ends.', 'success');
      }
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const toggleFav = async () => {
    try {
      if (isFav) await customerService.removeFavorite(mechId); else await customerService.addFavorite(mechId);
      setIsFav(!isFav);
      showToast(isFav ? t('{firstName} removed from favourites', { firstName }) : t('{firstName} added to favourites. Their offers will show first.', { firstName }), 'success');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };
  const status = job?.status;
  const isPaid = job?.payment?.status === 'paid';
  const isRated = !!job?.rating?.customerRating;
  const free = !!job?.guaranteeOf && !price; // a repair under the guarantee

  // They drive to the mechanic, so the workshop is what matters.
  const toWorkshop = job?.place === 'workshop';
  const workshop = toWorkshop && mech?.workshop?.coordinates?.length === 2 ? mech.workshop : null;
  const markers = useMemo(() => {
    if (!job) return [];
    if (workshop) return [{ id: 'me', type: 'customer', position: job.location.coordinates }, { id: 'shop', type: 'mechanic', position: workshop.coordinates, label: firstName }];
    const list = [{ id: 'me', type: 'customer', position: job.location.coordinates }];
    if (mechanicPos && !['completed', 'cancelled'].includes(status)) {
      list.push({ id: 'mech', type: 'mechanic', position: mechanicPos, label: firstName });
    }
    if (job.tow?.destination) list.push({ id: 'tow', type: 'job', position: job.tow.destination.coordinates, label: 'Drop-off' });
    return list;
  }, [job, mechanicPos, status, firstName]); // eslint-disable-line react-hooks/exhaustive-deps
  const fit = useMemo(() => markers.map((m) => m.position), [markers]);

  // The mechanic pulled out: the same request goes out again, without filling it in twice.
  const canSendAgain = status === 'cancelled' && job?.cancellation?.by === 'mechanic' && !job.guaranteeOf && !job.fitOrder
    && Date.now() - new Date(job.cancellation.at) < 24 * 3600_000 && user?.role === 'customer';
  const eta = route?.durationMin;
  const headline = (() => {
    if (toWorkshop && ['assigned', 'accepted'].includes(status)) return t('Drive to {name}’s workshop', { name: firstName });
    switch (status) {
      case 'assigned':
      case 'accepted': return t('{name} accepted your request', { name: firstName });
      case 'on_the_way': return eta ? t('{name} arrives in {min} min', { name: firstName, min: eta }) : t('{name} is on the way', { name: firstName });
      case 'arrived': return t('{name} has arrived', { name: firstName });
      case 'in_progress': return t('Work in progress');
      case 'completed': return t(isPaid && !free ? 'Job done and paid' : 'Job done');
      case 'cancelled': return t('This request was cancelled');
      case 'pending': return t('Still waiting for offers');
      default: return t('Loading…');
    }
  })();
  const subline = (() => {
    if (toWorkshop && status === 'accepted') return mech?.workshop?.address || t('Call {name} for the address.', { name: firstName });
    switch (status) {
      case 'accepted': return t('They’re getting ready to leave. You’ll see them move on the map.');
      case 'on_the_way': return route ? t('{km} km away by road.', { km: route.distanceKm }) : t('Live location appears once they start driving.');
      case 'arrived': return t('Meet them at your car.');
      case 'in_progress': return t('They’ll mark the job done when it’s fixed.');
      case 'completed': return free ? t('This repair was free.') : isPaid ? t(isRated ? 'Thanks for rating your mechanic.' : 'How did it go?') : t('Pay {price} to finish.', { price: pkr(price) });
      case 'cancelled': return ['open', 'confirmed'].includes(job.fakeReport?.status) ? t('{name} waited at the pin but couldn’t find you. If you were there, contact us from the Help page.', { name: firstName }) : canSendAgain ? t('{name} can’t come. Send your request again and other mechanics nearby will see it straight away.', { name: firstName }) : '';
      default: return '';
    }
  })();

  const cancel = async (reason) => {
    setCancelling(true);
    try {
      const { warning } = await bookingService.cancel(serviceId, reason);
      setCancelOpen(false);
      showToast(warning ? t('Job cancelled. {warning}', { warning }) : 'Job cancelled.', 'info');
      refresh();
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setCancelling(false);
    }
  };

  const sendAgain = async () => {
    setSending(true);
    try {
      await bookingService.again(serviceId);
      navigate('/request-service');
    } catch (e) {
      showToast(e.message, 'error');
      setSending(false);
    }
  };

  const submitRating = async (rating, comment, tags) => {
    await mechanicService.rateService(serviceId, rating, comment, tags);
    showToast('Thanks for your rating!', 'success');
    setRateOpen(false);
    refresh();
  };

  if (error && !job) {
    return (
      <div className="book book--loading">
        <p>{t(error)}</p>
        <Link to="/request-service">{t('Back to requests')}</Link>
      </div>
    );
  }
  if (!job) return <div className="book book--loading"><Loader2 className="spin" size={28} />{' '}{t('Loading your job…')}</div>;
  if (status === 'pending') return <Navigate to="/request-service" replace />;

  const canCancel = ['assigned', 'accepted', 'on_the_way', 'arrived'].includes(status);
  const current = stepIndex(status);

  return (
    <div className="book">
      <LiveMap
        className="book__map"
        center={job.location.coordinates}
        centerKey={0}
        markers={markers}
        route={route?.path}
        fit={fit}
        fitPadding={SHEET_PADDING()}
      />

      <aside className="book__sheet">
        <div className="book__panel">
          <div>
            <h1 className="book__title">{headline}</h1>
            {subline && <p className="book__sub">{subline}</p>}
          </div>

          {status !== 'cancelled' && (
            <ol className="trip-steps" aria-label={t('Job progress')}>
              {STEPS.filter((s) => !(toWorkshop && s.status === 'on_the_way')).map((s) => ({ ...s, i: stepIndex(s.status) })).map(({ i, ...s }) => (
                <li key={s.status} className={i < current ? 'is-done' : i === current ? 'is-now' : ''}>
                  <span className="trip-steps__dot" />
                  <span className="trip-steps__label">{t(s.label)}</span>
                </li>
              ))}
            </ol>
          )}

          {job.change?.at && canEdit(job) && (
            <p className="asks-one" role="status">{t('Waiting for {name} to agree to your change.', { name: firstName })} {(job.change.what || []).map((w) => t(CHANGED[w])).join(t(',') + ' ')}</p>
          )}
          {workshop && ['assigned', 'accepted'].includes(status) && (
            <a className="book__cta trip-directions" href={`https://www.google.com/maps/dir/?api=1&destination=${workshop.coordinates.join(',')}&travelmode=driving`} target="_blank" rel="noreferrer"><Navigation size={19} aria-hidden="true" /> {t('Directions to the workshop')}</a>
          )}

          {mech && (
            <div className="trip-mech">
              <span className="offer__avatar">{mech.user?.avatar ? <img src={resolveAssetUrl(mech.user.avatar)} alt="" /> : initials(mechName)}</span>
              <div className="trip-mech__who">
                <strong>{mechName}</strong>
                <span className="offer__meta">
                  <span className="verified"><BadgeCheck size={15} aria-hidden="true" /> {t('Verified')}</span>
                  <span><Star size={13} /> {mech.rating?.count >= 5 ? mech.rating.average.toFixed(1) : t('New')}</span>
                  {mech.specialties?.length > 0 && <span>{mech.specialties.slice(0, 2).join(', ')}</span>}
                </span>
                <button type="button" className="offer__see" onClick={() => setProfileOpen(true)}>{t('See their work')}</button>
              </div>
              <div className="trip-mech__actions">
                {!['completed', 'cancelled'].includes(status) && <JobCall serviceId={serviceId} otherName={firstName} className="trip-icon-btn" iconOnly onChat={() => { setChatOpen(true); setUnread(0); }} />}
                {!['completed', 'cancelled'].includes(status) && (
                  <button type="button" className="trip-icon-btn" onClick={() => { setChatOpen(true); setUnread(0); }} aria-label={t('Chat with {firstName}', { firstName })}>
                    <MessageCircle size={18} />
                    {unread > 0 && <span className="trip-icon-btn__badge">{unread}</span>}
                  </button>
                )}
              </div>
            </div>
          )}

          {user?.role === 'customer' && <StartCode workshop={toWorkshop} code={job.startCode} name={firstName} arrived={status === 'arrived'} />}
          {user?.role === 'customer' && <ExtraCosts job={job} name={firstName} onDone={refresh} />}

          <dl className="trip-facts">
            <div><dt>{job.notes?.startsWith('Parts:') || job.extras?.some((e) => e.status === 'approved') ? t('Total with extra costs') : t('Agreed price')}</dt><dd className="trip-facts__price">{free ? t('Free') : pkr(price)}</dd></div>
            <div><dt><Wrench size={14} /> {t('Problem')}</dt><dd>{job.issue}</dd></div>
            <div><dt><Car size={14} /> {t('Car')}</dt><dd>{job.vehicle.make} {job.vehicle.model} {job.vehicle.year}{job.vehicle.type && job.vehicle.type !== 'car' ? ` (${t(vehicleTypeLabel(job.vehicle.type))})` : ''}</dd></div>
            <div><dt><MapPin size={14} /> {t('Location')}</dt><dd>{job.location.address || t('Pinned location')}</dd></div>
            {job.landmark && <div><dt>{t('Landmark')}</dt><dd>{job.landmark}</dd></div>}
            {job.place && job.place !== 'roadside' && <div><dt>{t('Where')}</dt><dd>{t(placeLabel(job.place))}</dd></div>}
            {job.visitOnly && <div><dt>{t('Paid for')}</dt><dd>{t('The visit only')}</dd></div>}
            {job.tow?.destination && <div><dt><Flag size={14} /> {t('Take the car to')}</dt><dd>{job.tow.destination.address || t('Pinned location')}</dd></div>}
            {job.payment?.tip > 0 && <div><dt>{t('Tip')}</dt><dd>{pkr(job.payment.tip)}</dd></div>}
            {job.isScheduled && <div><dt><CalendarClock size={14} />{' '}{t('Booked for')}</dt><dd>{new Date(job.scheduleDate).toLocaleString('en-PK', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</dd></div>}
          </dl>
          {job.images?.length > 0 && (
            <div className="photo-strip trip-photos">
              {job.images.map((u) => <a key={u} href={resolveAssetUrl(u)} target="_blank" rel="noreferrer"><img src={resolveAssetUrl(u)} alt={t('Problem')} /></a>)}
            </div>
          )}

          <VoicePlayer url={job.voiceNote} />
          <JobPhotos photos={job.photos} />

          {status === 'completed' && !isPaid && (
            <button type="button" className="book__cta" onClick={() => setPayOpen(true)}>{t('Pay {price}', { price: pkr(price) })}</button>
          )}
          {status === 'completed' && isPaid && !isRated && !job.guaranteeOf && (
            <button type="button" className="book__cta" onClick={() => setRateOpen(true)}>{t('Rate {firstName}', { firstName })}</button>
          )}
          {status === 'completed' && isPaid && isRated && (
            <div className="trip-done">
              <CheckCircle2 size={22} />
              <span>{t('All done. You gave {customerRating} stars.', { customerRating: job.rating.customerRating })}</span>
            </div>
          )}
          {status === 'completed' && isPaid && mechId && isFav !== null && (
            <button type="button" className={`trip-fav ${isFav ? 'is-on' : ''}`} onClick={toggleFav} aria-pressed={isFav}>
              <Heart size={17} fill={isFav ? 'currentColor' : 'none'} /> {isFav ? t('{firstName} is a favourite', { firstName }) : t('Add {firstName} to favourites', { firstName })}
            </button>
          )}
          {status === 'completed' && mechId && user?.role === 'customer' && !job.fitOrder && (
            <Link
              to="/request-service"
              state={{ askFirst: { _id: mechId, name: firstName }, problem: PROBLEMS.some((p) => p.id === job.problem) ? job.problem : undefined, vehicle: job.vehicle }}
              className="book__raise-btn trip-after__btn is-secondary"
            >
              {t('Book {name} again', { name: firstName })}
            </Link>
          )}
          {status === 'completed' && user?.role === 'customer' && <Guarantee job={job} name={firstName} onDone={refresh} />}
          {canSendAgain && (
            <button type="button" className="book__cta" onClick={sendAgain} disabled={sending}>{sending ? <Loader2 className="spin" size={20} /> : t('Find another mechanic for {price}', { price: pkr(job.pricing.customerOffer) })}</button>
          )}
          {['completed', 'cancelled'].includes(status) && (
            <div className="trip-after">
              <Link
                to="/request-service"
                className={`book__raise-btn trip-after__btn${(status === 'completed' && !(isPaid && (isRated || job.guaranteeOf))) || canSendAgain ? ' is-secondary' : ''}`}
              >
                {t('Book another mechanic')}
              </Link>
              {status === 'completed' && <ReceiptButton kind="job" refId={serviceId} className="trip-after__receipt" label={isPaid || job.payment?.status === 'refunded' ? t('Receipt') : t('Bill')} />}
              <Link to="/history" className="trip-after__link">{t('See your history')}</Link>
              {user?.role === 'customer' && <ReportProblem kind="service" refId={serviceId} label={t('Report a problem')} />}
            </div>
          )}

          {!['completed', 'cancelled'].includes(status) && user?.role === 'customer' && (
            <div className="trip-safety">
              <button type="button" onClick={shareTrip}><Share2 size={16} /> {t('Share trip')}</button>
              {canEdit(job) && <button type="button" onClick={() => setEditOpen(true)}><Pencil size={16} /> {t('Change the place or problem')}</button>}
              {status !== 'pending' && <Emergency job={job} customer />}
            </div>
          )}

          {canCancel && (
            <button type="button" className="trip-cancel" onClick={() => setCancelOpen(true)} disabled={cancelling}>
              {cancelling ? t('Cancelling…') : t('Cancel job')}
            </button>
          )}
        </div>
      </aside>

      <JobChat
        serviceId={serviceId}
        selfId={user?.id || user?._id}
        role="customer"
        otherName={firstName}
        open={chatOpen}
        onClose={() => setChatOpen(false)}
        onUnread={setUnread}
      />

      <CancelJob job={job} name={firstName} open={cancelOpen} onClose={() => setCancelOpen(false)} onCancel={cancel} onEdit={canEdit(job) && user?.role === 'customer' ? () => setEditOpen(true) : undefined} />
      <EditRequest job={job} open={editOpen} onClose={() => setEditOpen(false)} onSaved={refresh} />
      <MechanicProfileModal mechanicId={profileOpen ? mechId : null} onClose={() => setProfileOpen(false)} />
      <PaymentModal
        isOpen={payOpen}
        onClose={() => setPayOpen(false)}
        amount={price}
        serviceRequestId={serviceId}
        onSuccess={() => { setPayOpen(false); refresh(); setRateOpen(true); }}
      />
      <RatingModal
        isOpen={rateOpen}
        onClose={() => setRateOpen(false)}
        onSubmit={submitRating}
        mechanicName={mechName}
      />
    </div>
  );
};

export default TrackingPage;
