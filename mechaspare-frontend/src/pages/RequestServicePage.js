// src/pages/RequestServicePage.js
//
// Book a mechanic, inDrive style:
//   1. Pan the map to where you are, say what's wrong and name your price.
//   2. The request goes to nearby mechanics; they accept your price or offer their own.
//   3. Accept the offer you like (or raise your price) and track the mechanic.

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { CircleDot, Wrench, LocateFixed, Search, Minus, Droplets, ClipboardCheck, BatteryCharging, Plus, Star, X, Loader2, MapPin, ShieldCheck, Award, Eye, BadgeCheck, Pencil, UsersRound } from 'lucide-react';
import AutoAccept from '../components/Booking/AutoAccept';
import OfferTimer, { untilOf } from '../components/Booking/OfferTimer';
import CounterOffer from '../components/Booking/CounterOffer';
import LiveMap from '../components/Map/LiveMap';
import { bookingService, pkr } from '../services/bookingService';
import { useRealtime, joinServiceRoom } from '../services/realtime';
import { useToast } from '../contexts/ToastContext';
import useAuth from '../hooks/useAuth';
import { useGarageStore } from '../stores/garageStore';
import PhoneVerify from '../components/Auth/PhoneVerify';
import SavedPlaces from '../components/Booking/SavedPlaces';
import WhenPicker from '../components/Booking/WhenPicker';
import PhotoPicker from '../components/Booking/PhotoPicker';
import VoiceNote from '../components/Booking/VoiceNote';
import VehicleKind from '../components/Booking/VehicleKind';
import EditRequest from '../components/Booking/EditRequest';
import CancelJob from '../components/Booking/CancelJob';
import { PLACES, PROBLEMS, issueLine } from '../config/requests';
import { resolveAssetUrl } from '../services/sparePartsService';
import { orderService } from '../services/orderService';
import { useT } from '../i18n';
import PricePlate from '../components/Cards/PricePlate';
import PriceRange, { PriceSignal } from '../components/Booking/PriceRange';
import { PauseNotice } from '../components/Booking/JobRules';
import TowPlace from '../components/Booking/TowPlace';
import MechanicProfileModal from '../components/Mechanic/MechanicProfileModal';
import { loadSite, usePrices } from '../stores/siteStore';
import NotificationsCard from '../components/UI/NotificationsCard';
import './RequestServicePage.scss';

// Common jobs with a set price. The prices come from the server.
const FIXED_ICONS = { jump_start: BatteryCharging, tyre_change: CircleDot, oil_change: Droplets, checkup: ClipboardCheck };
const asProblem = (j) => ({ id: j.id, label: j.label, price: j.price, fixedJob: j.id, type: 'maintenance' });
const MAKES = ['Suzuki', 'Toyota', 'Honda', 'Kia', 'Hyundai', 'Daihatsu', 'Changan', 'MG', 'Nissan', 'Other'];
const DEFAULT_CENTER = [33.6844, 73.0479]; // Islamabad
const VEHICLE_KEY = 'mechaspare-last-vehicle';
// Keep markers clear of the floating booking sheet on wide screens.
const SHEET_PADDING = () => (typeof window !== 'undefined' && window.innerWidth > 860
  ? { topLeft: [470, 80], bottomRight: [70, 70] }
  : { topLeft: [50, 50], bottomRight: [50, 60] });

const initials = (name = '') => name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
const fmtElapsed = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const BEST = { price: 'Lowest price', time: 'Arrives first', rating: 'Highest rated' };

const RequestServicePage = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { user } = useAuth();
  const t = useT();

  // ---- where ----
  const savedCoords = user?.location?.coordinates;
  const startCenter = Array.isArray(savedCoords) && savedCoords.length === 2 ? savedCoords.map(Number) : DEFAULT_CENTER;
  const [center, setCenter] = useState(startCenter);
  const [flyTo, setFlyTo] = useState({ to: startCenter, key: 0 });
  const [place, setPlace] = useState({ address: '', city: '', province: '' });
  const [placeLoading, setPlaceLoading] = useState(true);
  const [dragging, setDragging] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);

  // ---- what ----
  const lastVehicle = useMemo(() => {
    try { return JSON.parse(localStorage.getItem(VEHICLE_KEY)) || {}; } catch { return {}; }
  }, []);
  const routerLocation = useLocation();
  const presetProblem = PROBLEMS.find((p) => p.id === routerLocation.state?.problem) || null;
  const [problem, setProblem] = useState(presetProblem);
  const [vehicle, setVehicle] = useState(() => {
    const v = routerLocation.state?.vehicle || lastVehicle;
    return { make: v.make || 'Suzuki', model: v.model || '', year: v.year || '', type: v.type || 'car', fuel: v.fuel || '' };
  });
  const [landmark, setLandmark] = useState('');
  const [voiceNote, setVoiceNote] = useState('');
  const [where, setWhere] = useState('roadside'); // roadside, home or the mechanic's workshop
  const [askFirst, setAskFirst] = useState(routerLocation.state?.askFirst || null); // { _id, name }: a mechanic they had before
  const [owed, setOwed] = useState(0); // from jobs cancelled late
  useEffect(() => { if (user?.role === 'customer') bookingService.fees().then((d) => setOwed(d.total)).catch(() => {}); }, [user?.role]);
  const [notes, setNotes] = useState('');
  const [when, setWhen] = useState(null); // null = now, else ISO time
  const [photos, setPhotos] = useState([]);
  // "Get it fitted": arriving from a parts order (?fit=<orderId>).
  const fitOrderId = new URLSearchParams(routerLocation.search).get('fit');
  useEffect(() => {
    if (!fitOrderId || !/^[a-f\d]{24}$/i.test(fitOrderId)) return;
    orderService.getOrderById?.(fitOrderId).then((o) => {
      if (!o) return;
      setProblem(PROBLEMS.find((p) => p.id === 'other') || PROBLEMS[PROBLEMS.length - 1]);
      setNotes(`Fit parts from order #${String(o._id).slice(-6).toUpperCase()}: ${o.items.map((i) => `${i.quantity} x ${i.name}`).join(', ')}`.slice(0, 400));
    }).catch(() => {});
  }, [fitOrderId]);
  const savedCars = useGarageStore((st) => st.vehicles);
  const [offer, setOffer] = useState(presetProblem ? presetProblem.price : 2000);
  const [offerTouched, setOfferTouched] = useState(false);
  const [autoAccept, setAutoAccept] = useState(false); // book the first mechanic who agrees to this price
  const [submitting, setSubmitting] = useState(false);

  // ---- searching ----
  const [job, setJob] = useState(null); // open request
  const [offers, setOffers] = useState([]);
  const [near, setNear] = useState(null); // free mechanics the request reaches
  const [endsAt, setEndsAt] = useState(null);
  const [asking, setAsking] = useState(null); // { name, until } while only one mechanic is asked
  const [ended, setEnded] = useState(null); // { id, price, higher }: nobody took it in time
  const [editOpen, setEditOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [busyOffer, setBusyOffer] = useState(null);
  const [raiseBy, setRaiseBy] = useState(0);
  const [profileId, setProfileId] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [booting, setBooting] = useState(true);

  // Resume a request that's already open or under way.
  useEffect(() => {
    let alive = true;
    bookingService.getActive()
      .then((active) => {
        if (!alive || !active) return;
        if (active.status === 'pending') {
          setJob(active);
          setOffer(active.pricing.customerOffer);
          setAutoAccept(!!active.autoAccept);
          const c = active.location.coordinates;
          setCenter(c);
          setFlyTo({ to: c, key: Date.now() });
          setPlace({ address: active.location.address || '', city: active.location.city || '', province: active.location.province || '' });
        } else {
          navigate(`/track/${active._id}`, { replace: true });
        }
      })
      .catch(() => {})
      .finally(() => alive && setBooting(false));
    return () => { alive = false; };
  }, [navigate]);

  // Try the device location once (only when not resuming a request).
  const locate = useCallback((silent = false) => {
    if (!('geolocation' in navigator)) {
      if (!silent) showToast('Location is not available on this device. Move the map or search for your address.', 'info');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const c = [pos.coords.latitude, pos.coords.longitude];
        setCenter(c);
        setFlyTo({ to: c, key: Date.now() });
        setLocating(false);
      },
      () => {
        setLocating(false);
        if (!silent) showToast("Couldn't get your location. Allow location access, or move the map to where you are.", 'info');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  }, [showToast]);

  useEffect(() => { if (!booting && !job) locate(true); }, [booting]); // eslint-disable-line react-hooks/exhaustive-deps

  // Address for the pin, after the map settles.
  useEffect(() => {
    if (job) return undefined;
    setPlaceLoading(true);
    const t = setTimeout(() => {
      bookingService.reverse(center[0], center[1])
        .then((p) => setPlace({ address: p.address, city: p.city, province: p.province }))
        .catch(() => setPlace({ address: `${center[0].toFixed(5)}, ${center[1].toFixed(5)}`, city: '', province: '' }))
        .finally(() => setPlaceLoading(false));
    }, 450);
    return () => clearTimeout(t);
  }, [center, job]);

  // Address search (debounced).
  useEffect(() => {
    if (query.trim().length < 3) { setResults([]); return undefined; }
    setSearching(true);
    const t = setTimeout(() => {
      bookingService.searchPlaces(query)
        .then(setResults)
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 500);
    return () => clearTimeout(t);
  }, [query]);

  const pickResult = (r) => {
    setCenter(r.coordinates);
    setFlyTo({ to: r.coordinates, key: Date.now() });
    setPlace({ address: r.address || r.name, city: r.city, province: r.province });
    setQuery('');
    setResults([]);
  };

  // Set prices arrive after the page opens, and can change while it's open.
  const prices = usePrices();
  const withSetPrice = (p) => ({ ...p, price: prices?.fixedJobs.find((j) => j.id === p.like)?.price || p.price });

  const chooseProblem = (p) => {
    // A set price can't be changed, and what was typed for another problem doesn't carry over from it.
    if (p.fixedJob || problem?.fixedJob || !offerTouched) { setOffer(p.price); setOfferTouched(false); }
    setProblem(p);
  };

  const wantedJob = routerLocation.state?.problem;
  useEffect(() => {
    if (problem?.like) {
      const p = withSetPrice(problem);
      setProblem(p);
      if (!offerTouched) setOffer(p.price);
      return;
    }
    const id = problem ? problem.fixedJob : wantedJob;
    const listed = id && prices?.fixedJobs.find((j) => j.id === id);
    if (listed && (!problem || problem.price !== listed.price)) { setProblem(asProblem(listed)); setOffer(listed.price); }
  }, [prices]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- towing: where to, and a suggested price for the distance ----
  const isTow = problem?.type === 'tow';
  const [towTo, setTowTo] = useState(null);
  const [towKm, setTowKm] = useState(null);
  const pinKey = center.map((n) => n.toFixed(3)).join(',');
  useEffect(() => {
    if (!isTow || !towTo) { setTowKm(null); return undefined; }
    let live = true;
    bookingService.route(center, towTo.coordinates).then((r) => live && setTowKm(r.distanceKm)).catch(() => live && setTowKm(null));
    return () => { live = false; };
  }, [isTow, towTo, pinKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const towPrice = prices?.tow && towKm != null ? Math.round((prices.tow.base + prices.tow.perKm * towKm) / 100) * 100 : null;
  useEffect(() => { if (isTow && towPrice && !offerTouched) setOffer(towPrice); }, [isTow, towPrice]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- what this job usually costs around here ----
  const [area, setArea] = useState(null); // { job, range, limited }
  const [priceLoading, setPriceLoading] = useState(false);
  const priceJob = problem && !problem.fixedJob && !fitOrderId && problem.id !== 'other' ? problem.id : null;
  const towKey = isTow && towTo ? `${towTo.coordinates.join(',')}|${towKm ?? ''}` : '';
  useEffect(() => {
    if (!priceJob || job || (isTow && !towTo)) { setArea(null); setPriceLoading(false); return undefined; }
    let live = true;
    setPriceLoading(true);
    const timer = setTimeout(() => {
      bookingService.priceRange({
        job: priceJob, lat: center[0], lng: center[1], at: when || undefined, vehicle: vehicle.type,
        ...(isTow ? { toLat: towTo.coordinates[0], toLng: towTo.coordinates[1], km: towKm ?? undefined } : {}),
      }).then((d) => live && setArea(d.range ? { ...d, job: priceJob } : null)).catch(() => live && setArea(null)).finally(() => live && setPriceLoading(false));
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [priceJob, pinKey, when, towKey, vehicle.type, !!job]); // eslint-disable-line react-hooks/exhaustive-deps
  const range = area?.job === priceJob ? area?.range : null;
  useEffect(() => { if (range && !offerTouched) setOffer(range.fair); }, [range]); // eslint-disable-line react-hooks/exhaustive-deps
  const lowest = area?.limited && range ? range.min : 100;
  const highest = area?.limited && range ? range.max : Infinity;

  const nudgeOffer = (delta) => { setOfferTouched(true); setOffer((o) => Math.min(highest, Math.max(lowest, Math.round((Number(o) || 0) + delta)))); };

  // ---- send request ----
  // Servers without text messages don't ask for a confirmed number.
  const needsPhone = user && !user.phoneVerified && user.phoneRequired !== false;
  /** True when everything is filled in; otherwise says what to fix. */
  const ready = () => {
    if (needsPhone) {
      showToast('Confirm your phone number first. It’s just above the button.', 'error');
      document.getElementById('book-phone')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }
    if (!problem) { showToast('Pick what the problem is first.', 'error'); return false; }
    if (isTow && !towTo) { showToast('Choose where the car should be taken.', 'error'); return false; }
    if (!vehicle.model.trim()) { showToast('Add your car model so the mechanic brings the right tools.', 'error'); return false; }
    const year = Number(vehicle.year);
    if (!year || year < 1970 || year > new Date().getFullYear() + 1) { showToast('Add the year your car was made, e.g. 2016.', 'error'); return false; }
    if (offer < lowest || offer > highest) {
      showToast(t('Offers for this job here are between {min} and {max}.', { min: pkr(lowest), max: pkr(highest) }), 'error');
      return false;
    }
    return true;
  };
  const submit = async () => {
    if (!ready()) return;
    const year = Number(vehicle.year);
    setSubmitting(true);
    try {
      localStorage.setItem(VEHICLE_KEY, JSON.stringify({ ...vehicle, year }));
      const data = await bookingService.createRequest({
        serviceType: problem.type,
        fixedJob: problem.fixedJob,
        problem: problem.fixedJob ? undefined : problem.id,
        tow: isTow ? { destination: towTo, km: towKm ?? undefined } : undefined,
        isEmergency: problem.type === 'emergency',
        vehicle: { make: vehicle.make, model: vehicle.model.trim(), year, type: vehicle.type, fuel: vehicle.fuel || undefined },
        issue: issueLine(problem.label, notes),
        landmark: landmark.trim() || undefined,
        voiceNote: voiceNote || undefined,
        place: isTow ? undefined : where,
        askFirst: askFirst?._id,
        details: notes.trim() || undefined,
        location: { coordinates: center, address: place.address, city: place.city, province: place.province },
        pricing: { customerOffer: Math.round(offer) },
        autoAccept: autoAccept && !problem.fixedJob,
        scheduleDate: when || undefined,
        images: photos.length ? photos : undefined,
        fitOrder: fitOrderId || undefined,
      });
      setJob(data.serviceRequest);
      setEnded(null);
      setAskFirst(null);
      setOffers([]);
      setElapsed(0);
      setWiderKm(data.serviceRequest.searchKm || null);
      if (!data.notifiedMechanics && !askFirst) {
        showToast('No mechanics are online near you yet. Your request stays open while more come online.', 'info');
      }
    } catch (e) {
      showToast(e.message, 'error');
      if (e.data?.askEveryone) setAskFirst(null); // the next tap asks all mechanics nearby
      if (problem.fixedJob) loadSite(true); // the price may have just changed
    } finally {
      setSubmitting(false);
    }
  };

  // A tap while the address is still loading (GPS just moved the pin) isn't lost:
  // it's sent as soon as the address is ready. A price that wasn't on the button yet is shown first.
  const settling = placeLoading || (priceLoading && !offerTouched);
  const [queued, setQueued] = useState(false);
  const submitRef = useRef(submit);
  submitRef.current = submit;
  useEffect(() => {
    if (!queued || settling) return;
    setQueued(false);
    if (range && !offerTouched && range.fair !== offer) showToast(t('The usual price here is {price}. Press the button again to send it.', { price: pkr(range.fair) }), 'info');
    else submitRef.current();
  }, [queued, settling]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- live offers ----
  const jobId = job?._id;
  const [widerKm, setWiderKm] = useState(null); // nobody closer answered, so mechanics this far away are asked too
  const [seen, setSeen] = useState(0); // mechanics who have looked at the request
  const loadOffers = useCallback(async () => {
    if (!jobId) return;
    try {
      const data = await bookingService.getOffers(jobId);
      if (data.status !== 'pending') {
        if (data.status === 'cancelled') {
          if (data.expired) setEnded({ id: jobId, price: data.customerOffer || offer, higher: data.higherOffer });
          setJob(null);
          return;
        }
        navigate(`/track/${jobId}`, { replace: true });
        return;
      }
      setOffers(data.offers.map((o) => ({ ...o, until: untilOf(o.secondsLeft) })));
      setSeen(data.seen || 0);
      setNear(data.near ?? null);
      setEndsAt(untilOf(data.secondsLeft));
      setAsking(data.asking ? { name: data.asking.name, until: untilOf(data.asking.secondsLeft) } : null);
      setWiderKm(data.widened ? data.searchKm : null);
    } catch { /* keep the list we have */ }
  }, [jobId, navigate]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!jobId) return undefined;
    const leave = joinServiceRoom(jobId);
    loadOffers();
    const poll = setInterval(loadOffers, 8000); // fallback if the socket drops
    const tick = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => { clearInterval(poll); clearInterval(tick); if (leave) leave(); };
  }, [jobId, loadOffers]);

  useRealtime('new-offer', (payload) => {
    if (!payload || String(payload.serviceRequestId) !== String(jobId)) return;
    setOffers((list) => {
      const rest = list.filter((o) => String(o._id) !== String(payload.offer._id) && String(o.mechanic._id) !== String(payload.offer.mechanic._id));
      return [...rest.map(({ best, bestFor, ...o }) => o), { ...payload.offer, until: untilOf(payload.offer.secondsLeft) }].sort((a, b) => (!!b.isFavorite - !!a.isFavorite) || a.price - b.price);
    });
    loadOffers(); // the server knows which mechanics are favourites
  });

  // Skipped, offline, or busy with another job.
  useRealtime('offer-withdrawn', (p) => { if (jobId && String(p?.serviceRequestId) === String(jobId)) setOffers((list) => list.filter((o) => String(o.mechanic._id) !== String(p.mechanicId))); });
  useRealtime('request-seen', (p) => { if (jobId && String(p?.serviceRequestId) === String(jobId)) setSeen((n) => Math.max(n, p.seen)); });

  // Booked from the mechanic's side (they took your price), or cancelled.
  useRealtime('service-status-updated', (p) => { if (jobId && String(p?.serviceRequestId) === String(jobId)) loadOffers(); });

  const acceptOffer = async (o) => {
    setBusyOffer(o._id);
    try {
      await bookingService.acceptOffer(jobId, o._id);
      showToast(t('{name} is booked for {price}.', { name: o.mechanic.name, price: pkr(o.price) }), 'success');
      navigate(`/track/${jobId}`);
    } catch (e) {
      showToast(e.message, 'error');
      loadOffers();
    } finally {
      setBusyOffer(null);
    }
  };

  const changeAutoAccept = async (on) => {
    setAutoAccept(on);
    if (!jobId) return;
    try { await bookingService.setAutoAccept(jobId, on); } catch (e) { setAutoAccept(!on); showToast(e.message, 'error'); }
  };

  const declineOffer = async (o) => {
    setOffers((list) => list.filter((x) => x._id !== o._id));
    try { await bookingService.declineOffer(jobId, o._id); } catch { loadOffers(); }
  };

  const raiseOffer = async () => {
    if (!raiseBy) return;
    const next = Math.round(job.pricing.customerOffer + raiseBy);
    try {
      await bookingService.changeOffer(jobId, next);
      setJob((j) => ({ ...j, pricing: { ...j.pricing, customerOffer: next } }));
      setOffer(next);
      setRaiseBy(0);
      setOffers([]); // mechanics answer the new price
      loadOffers();
      showToast(t('Offer raised to {next}. Nearby mechanics can see it now.', { next: pkr(next) }), 'success');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const cancelRequest = async (reason) => {
    try {
      await bookingService.cancel(jobId, reason);
      setCancelOpen(false);
      setJob(null);
      setOffers([]);
      showToast('Request cancelled.', 'info');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const sendAgain = async (amount) => {
    setSubmitting(true);
    try {
      const { serviceRequest } = await bookingService.again(ended.id, amount);
      setEnded(null);
      setOffers([]);
      setElapsed(0);
      setOffer(serviceRequest.pricing.customerOffer);
      setJob(serviceRequest);
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // ---- map content ----
  const markers = useMemo(() => {
    if (!job) return [];
    return [
      { id: 'me', type: 'customer', position: job.location.coordinates },
      ...offers.filter((o) => o.mechanic.coordinates).map((o) => ({
        id: `m-${o._id}`, type: 'mechanic', position: o.mechanic.coordinates, label: pkr(o.price),
      })),
    ];
  }, [job, offers]);
  const fit = useMemo(() => (job ? markers.map((m) => m.position) : null), [job, markers]);

  if (booting) {
    return <div className="book book--loading"><Loader2 className="spin" size={28} />{' '}{t('Loading map…')}</div>;
  }

  return (
    <div className="book">
      <LiveMap
        className="book__map"
        center={flyTo.to}
        centerKey={flyTo.key}
        zoom={16}
        pickMode={!job}
        picking={dragging}
        onDragStart={() => setDragging(true)}
        onCenterChange={(c) => { setDragging(false); setCenter(c); }}
        markers={markers}
        fit={fit}
        fitPadding={SHEET_PADDING()}
        pulseAt={job ? job.location.coordinates : null}
      >
        {!job && (
          <button type="button" className="book__locate" onClick={() => locate(false)} aria-label={t('Use my current location')}>
            {locating ? <Loader2 className="spin" size={20} /> : <LocateFixed size={20} />}
          </button>
        )}
      </LiveMap>

      <aside className="book__sheet" aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          {!job ? (
            <motion.div key="compose" className="book__panel" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.2 }}>
              <h1 className="book__title">{t('Get a mechanic')}</h1>
              <PauseNotice />
              {ended && (
                <section className="ended" role="status">
                  <h2>{t('No mechanic took your request')}</h2>
                  <p>{ended.higher ? t('You offered {price}. A higher price is usually answered faster.', { price: pkr(ended.price) }) : t('More mechanics may be free now. You can send it again.')}</p>
                  {ended.higher && <button type="button" className="book__raise-btn" disabled={submitting} onClick={() => sendAgain(ended.higher)}>{t('Send again for {price}', { price: pkr(ended.higher) })}</button>}
                  <button type="button" className="book__cancel" disabled={submitting} onClick={() => sendAgain()}>{ended.higher ? t('Send again at the same price') : t('Send again')}</button>
                </section>
              )}
              {askFirst && (
                <p className="asks-one"><span>{t('{name} is asked first. If they can’t come, other mechanics nearby are asked.', { name: askFirst.name })}</span><button type="button" onClick={() => setAskFirst(null)}>{t('Ask everyone')}</button></p>
              )}

              {/* Where */}
              <section className="book__block">
                <div className="book__where">
                  <MapPin size={18} />
                  <div>
                    <span className="book__label">{t('Help needed at')}</span>
                    <strong className={placeLoading ? 'is-loading' : ''}>
                      {dragging ? t('Move the map to your spot') : placeLoading ? t('Finding address…') : (place.address || t('Pinned location'))}
                    </strong>
                  </div>
                </div>
                <div className="book__search">
                  <Search size={17} />
                  <input
                    type="search"
                    placeholder={t('Search an address or landmark')}
                    aria-label={t('Search an address or landmark')}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {searching && <Loader2 className="spin" size={16} />}
                </div>
                <SavedPlaces
                  center={center}
                  place={place}
                  onPick={(p) => { setCenter(p.coordinates); setFlyTo({ to: p.coordinates, key: Date.now() }); setPlace({ address: p.address || p.label, city: p.city, province: p.province }); }}
                />
                <input className="book__landmark" maxLength={120} value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder={t('Landmark, e.g. opposite the petrol pump')} aria-label={t('Landmark (optional)')} />
                {results.length > 0 && (
                  <ul className="book__results" role="listbox">
                    {results.map((r) => (
                      <li key={r.id}>
                        <button type="button" onClick={() => pickResult(r)}>
                          <strong>{r.name}</strong>
                          <span>{r.address}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* What */}
              <section className="book__block">
                {prices?.fixedJobs.length > 0 && !fitOrderId && (
                  <>
                    <h2 className="book__h">{t('Set price, no bargaining')}</h2>
                    <div className="book__problems book__problems--set">
                      {prices.fixedJobs.map((j) => {
                        const Icon = FIXED_ICONS[j.id] || Wrench;
                        const on = problem?.fixedJob === j.id;
                        return (
                          <button type="button" key={j.id} data-fixed={j.id} className={`problem ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => chooseProblem(asProblem(j))}>
                            <span className="problem__icon"><Icon size={20} aria-hidden="true" /></span>
                            <span>{t(j.label)}<b className="problem__price">{pkr(j.price)}</b></span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
                <h2 className="book__h">{prices?.fixedJobs.length > 0 && !fitOrderId ? t('Or name your price') : t("What's wrong?")}</h2>
                <div className="book__problems">
                  {PROBLEMS.filter((p) => !prices?.jobsOff?.includes(p.id)).map((p) => {
                    const Icon = p.icon;
                    return (
                      <button
                        type="button"
                        key={p.id}
                        data-problem={p.id}
                        className={`problem ${problem?.id === p.id ? 'is-on' : ''}`}
                        aria-pressed={problem?.id === p.id}
                        onClick={() => chooseProblem(withSetPrice(p))}
                      >
                        <span className="problem__icon"><Icon size={20} aria-hidden="true" /></span>
                        <span>{t(p.label)}</span>
                      </button>
                    );
                  })}
                </div>
                {isTow && (
                  <>
                    <TowPlace value={towTo} onChange={setTowTo} />
                    {towKm != null && <p className="book__hint">{t('About {km} km by road.', { km: towKm })}</p>}
                  </>
                )}
                <textarea
                  className="book__notes"
                  rows={2}
                  maxLength={400}
                  placeholder={t('Anything the mechanic should know? (optional)')}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
                <PhotoPicker value={photos} onChange={setPhotos} />
                <VoiceNote value={voiceNote} onChange={setVoiceNote} />
              </section>

              {!isTow && (
                <section className="book__block">
                  <fieldset className="places">
                    <legend>{t('Where should it be fixed?')}</legend>
                    {PLACES.map(([id, label]) => <button type="button" key={id} className={`chip ${where === id ? 'is-on' : ''}`} aria-pressed={where === id} onClick={() => setWhere(id)}>{t(label)}</button>)}
                  </fieldset>
                  <p className="book__hint">{t(PLACES.find(([id]) => id === where)[2])}</p>
                </section>
              )}

              <section className="book__block">
                <h2 className="book__h">{t('When?')}</h2>
                <WhenPicker value={when} onChange={setWhen} />
              </section>

              <section className="book__block">
                <h2 className="book__h">{t('Your car')}</h2>
                {savedCars.length > 0 && (
                  <div className="book__saved-cars">
                    {savedCars.map((v) => (
                      <button
                        type="button"
                        key={v.id}
                        className={`chip ${vehicle.model === v.model && vehicle.make === v.make && String(vehicle.year) === String(v.year) ? 'is-on' : ''}`}
                        onClick={() => setVehicle({ make: v.make, model: v.model, year: String(v.year), type: v.type || 'car', fuel: v.fuel || '' })}
                      >
                        {v.make} {v.model} {v.year}
                      </button>
                    ))}
                  </div>
                )}
                <div className="book__vehicle">
                  <VehicleKind value={vehicle} onChange={setVehicle} />
                  <select aria-label={t('Make')} value={vehicle.make} onChange={(e) => setVehicle({ ...vehicle, make: e.target.value })}>
                    {MAKES.map((m) => <option key={m} value={m}>{t(m)}</option>)}
                  </select>
                  <input aria-label={t('Model')} placeholder={t('Model, e.g. Mehran')} value={vehicle.model} onChange={(e) => setVehicle({ ...vehicle, model: e.target.value })} />
                  <input aria-label={t('Year')} placeholder={t('Year')} inputMode="numeric" maxLength={4} value={vehicle.year} onChange={(e) => setVehicle({ ...vehicle, year: e.target.value.replace(/\D/g, '') })} />
                </div>
              </section>

              {/* Price */}
              <section className="book__block">
                <h2 className="book__h">{problem?.fixedJob ? t('Price') : t('Your offer')}</h2>
                {problem?.fixedJob ? (
                  <div className="book__set-price">
                    <PricePlate value={problem.price} />
                    <p className="book__hint">{t('A set price for the work. New parts or oil, if needed, are extra, and the mechanic tells you the cost first.')}</p>
                  </div>
                ) : (<>
                <div className="book__price">
                  <button type="button" onClick={() => nudgeOffer(-100)} aria-label={t('Lower offer by 100')}><Minus size={18} /></button>
                  <label>
                    <span>{t('PKR')}</span>
                    <input
                      inputMode="numeric"
                      aria-label={t('Offer in PKR')}
                      value={offer}
                      onChange={(e) => { setOfferTouched(true); setOffer(Number(e.target.value.replace(/\D/g, '')) || 0); }}
                    />
                  </label>
                  <button type="button" onClick={() => nudgeOffer(100)} aria-label={t('Raise offer by 100')}><Plus size={18} /></button>
                </div>
                {range && <PriceRange range={range} offer={offer} limited={area.limited} onPick={(v) => { setOfferTouched(true); setOffer(v); }} />}
                <p className="book__hint">
                  {range ? null : isTow ? (towPrice ? t('A fair price for this distance is about {price}.', { price: pkr(towPrice) }) : t('Choose where the car should go to see a fair price.'))
                    : problem ? t('A fair starting offer is about {price}. Parts are extra.', { price: pkr(problem.price) }) : t('Pick a problem to see a fair starting offer.')}
                  {' '}{range && t('Parts are extra.')} {t('Mechanics can accept your price or offer their own.')}
                </p>
                {area?.mechanicsNearby != null && <p className="book__seen"><UsersRound size={18} aria-hidden="true" /> {area.mechanicsNearby === 0 ? t('No free mechanics close by right now. We’ll look further away.') : t(area.mechanicsNearby === 1 ? '{n} free mechanic near you' : '{n} free mechanics near you', { n: area.mechanicsNearby })}</p>}
                <AutoAccept checked={autoAccept} onChange={changeAutoAccept} price={offer} />
                </>)}
                {owed > 0 && <p className="signal is-low">{t('{price} from a job you cancelled is added to this bill.', { price: pkr(owed) })}</p>}
              </section>

              {needsPhone && (
                <div id="book-phone">
                  <PhoneVerify compact title={t('Confirm your number to book')} reason="Your mechanic needs to reach you. We’ll text a code to" />
                </div>
              )}

              <button type="button" className="book__cta" disabled={submitting || queued} onClick={() => { if (!settling) submit(); else if (ready()) setQueued(true); }}>
                {submitting || queued ? <Loader2 className="spin" size={20} /> : when
                  ? t('Book for {time}, {price}', { time: new Date(when).toLocaleString('en-PK', { weekday: 'short', hour: 'numeric', minute: '2-digit' }), price: pkr(offer) })
                  : t('Find a mechanic for {price}', { price: pkr(offer) })}
              </button>
              <p className="book__safety"><ShieldCheck size={15} /> {t('You only pay once the job is done.')}</p>
            </motion.div>
          ) : (
            <motion.div key="search" className="book__panel" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.2 }}>
              <div className="book__search-head">
                <div>
                  <h1 className="book__title">{offers.length ? t(offers.length === 1 ? '{n} offer' : '{n} offers', { n: offers.length }) : t('Finding mechanics')}</h1>
                  <p className="book__sub">{job.fixedJob ? t('Set price') : t('Your offer')} {pkr(job.pricing.customerOffer)} <span className="book__timer">{fmtElapsed(elapsed)}</span></p>
                </div>
                <button type="button" className="book__cancel" onClick={() => setCancelOpen(true)}>{t('Cancel')}</button>
              </div>

              {asking && <p className="asks-one" role="status">{t('We’re asking {name} first. If they can’t come, other mechanics nearby are asked.', { name: asking.name })} <OfferTimer until={asking.until} onEnd={loadOffers} /></p>}
              {!job.fixedJob && job.pricing.range?.fair && <PriceSignal offer={job.pricing.customerOffer} fair={job.pricing.range.fair} />}

              {!job.fixedJob && !(job.pricing.range?.max && job.pricing.customerOffer + 50 > job.pricing.range.max) && <div className="book__raise">
                <span>{t('Raise your offer')}</span>
                <div className="book__raise-chips">
                  {[50, 100, 200, 500].filter((d) => !job.pricing.range?.max || job.pricing.customerOffer + d <= job.pricing.range.max).map((d) => (
                    <button type="button" key={d} className={`chip ${raiseBy === d ? 'is-on' : ''}`} onClick={() => setRaiseBy(raiseBy === d ? 0 : d)}><span dir="ltr">+{d}</span></button>
                  ))}
                </div>
                {raiseBy > 0 && (
                  <button type="button" className="book__raise-btn" onClick={raiseOffer}>
                    {t('Offer {pkr}', { pkr: pkr(job.pricing.customerOffer + raiseBy) })}
                  </button>
                )}
              </div>}

              {!job.fixedJob && <AutoAccept checked={autoAccept} onChange={changeAutoAccept} price={job.pricing.customerOffer} />}
              {near > 0 && !asking && <p className="book__seen" role="status"><UsersRound size={18} aria-hidden="true" /> {t(near === 1 ? '{n} free mechanic can see your request' : '{n} free mechanics can see your request', { n: near })}</p>}
              {seen > 0 && <p className="book__seen" role="status"><Eye size={18} aria-hidden="true" /> {t(seen === 1 ? '{n} mechanic has looked at your request' : '{n} mechanics have looked at your request', { n: seen })}</p>}

              <ul className="offers">
                <AnimatePresence initial={false}>
                  {offers.map((o) => (
                    <motion.li
                      key={o._id}
                      layout
                      initial={{ opacity: 0, x: 24 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -24, height: 0, marginBottom: 0 }}
                      transition={{ duration: 0.22 }}
                      className={`offer ${o.best ? 'is-best' : ''}`}
                    >
                      {o.best && <p className="offer__best"><Award size={16} aria-hidden="true" /> <strong>{t('Best offer')}</strong> <span>{o.bestFor?.length ? o.bestFor.map((k) => t(BEST[k])).join(', ') : t('Good price, wait and rating together')}</span></p>}
                      <div className="offer__top">
                        <span className="offer__avatar">{o.mechanic.avatar ? <img src={resolveAssetUrl(o.mechanic.avatar)} alt="" /> : initials(o.mechanic.name)}</span>
                        <div className="offer__who">
                          <strong>{o.mechanic.name}{o.isFavorite && <span className="offer__fav" title={t('One of your favourites')}>{' '}{t('★ Favourite')}</span>}</strong>
                          <span className="offer__meta">
                            {o.mechanic.verified && <span className="verified"><BadgeCheck size={15} aria-hidden="true" /> {t('Verified')}</span>}
                            <span><Star size={13} /> {o.mechanic.isNew ? t('New') : o.mechanic.rating}{o.mechanic.ratingCount ? ` (${o.mechanic.ratingCount})` : ''}</span>
                            <span>{t('{n} jobs', { n: o.mechanic.completedJobs })}</span>
                            <button type="button" className="offer__see" onClick={() => setProfileId(o.mechanic._id)}>{t('See their work')}</button>
                          </span>
                        </div>
                        <div className="offer__price">
                          <PricePlate value={o.price} />
                          {o.isCustomerPrice ? <span className="offer__tag offer__tag--ok">{t('Your price')}</span> : <span className="offer__tag">{t('Counter-offer')}</span>}
                        </div>
                      </div>
                      <div className="offer__eta">
                        {o.mechanic.workshop !== undefined ? t('Workshop {km} km away: {address}', { km: o.distance, address: o.mechanic.workshop || t('Pinned location') })
                          : o.etaSaid ? t('Says they’ll arrive in {min} min ({km} km away)', { min: o.eta, km: o.distance })
                            : o.eta != null ? t('Arrives in about {min} min ({km} km away)', { min: o.eta, km: o.distance }) : t('Distance unknown')}
                        {' '}<OfferTimer until={o.until} onEnd={loadOffers} />
                      </div>
                      <div className="offer__actions">
                        <button type="button" className="offer__decline" onClick={() => declineOffer(o)} disabled={busyOffer === o._id}>{t('Decline')}</button>
                        <button type="button" className="offer__accept" onClick={() => acceptOffer(o)} disabled={!!busyOffer}>
                          {busyOffer === o._id ? <Loader2 className="spin" size={18} /> : t('Accept {price}', { price: pkr(o.price) })}
                        </button>
                      </div>
                      {!o.isCustomerPrice && !job.fixedJob && <CounterOffer job={job} offer={o} onSent={(counter, seconds) => setOffers((list) => list.map((x) => (x._id === o._id ? { ...x, counter, until: untilOf(seconds) } : x)))} />}
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>

              {offers.length === 0 && (
                <div className="book__waiting">
                  <div className="book__waiting-bar"><span /></div>
                  <p>{job.fixedJob ? t('The first mechanic to take your job is booked, and you go straight to the map.') : t('Nearby mechanics can see your request. Offers appear here as soon as they reply.')}</p>
                  {widerKm && <p className="book__hint">{t('Nobody close by has answered yet, so we’re also asking mechanics up to {km} km away. They may take longer to arrive.', { km: widerKm })}</p>}
                  {endsAt && !asking && <p className="book__hint">{t('Your request stays open for')} <OfferTimer until={endsAt} onEnd={loadOffers} /></p>}
                  {elapsed > 60 && !job.fixedJob && <p className="book__hint">{t('No offers yet. Raising your price usually gets a faster reply.')}</p>}
                </div>
              )}

              <NotificationsCard
                variant="prompt"
                title={t('Get an alert when offers arrive')}
                text={t('You can leave this page; we’ll tell you.')}
                dismissKey="notify-offers"
              />

              <div className="book__summary">
                <span><MapPin size={14} /> {job.location.address || t('Pinned location')}{job.landmark ? `${t(',')} ${job.landmark}` : ''}</span>
                <span>{job.vehicle.make} {job.vehicle.model}</span>
                <span>{job.issue}</span>
                {job.tow?.destination && <span>{t('Take the car to')}: {job.tow.destination.address}</span>}
                {job.isScheduled && <span>{t('Booked for {x}', { x: new Date(job.scheduleDate).toLocaleString('en-PK', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) })}</span>}
                <button type="button" className="book__edit" onClick={() => setEditOpen(true)}><Pencil size={15} aria-hidden="true" /> {t('Change the place or problem')}</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </aside>

      {job && <CancelJob job={job} open={cancelOpen} onClose={() => setCancelOpen(false)} onCancel={cancelRequest} onEdit={() => setEditOpen(true)} />}
      <EditRequest
        job={job}
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSaved={(j) => { setJob(j); setOffer(j.pricing.customerOffer); setOffers([]); setFlyTo({ to: j.location.coordinates, key: Date.now() }); loadOffers(); }}
      />
      <MechanicProfileModal mechanicId={profileId} onClose={() => setProfileId(null)} />

      {/* Close search results when tapping the map */}
      {results.length > 0 && <button type="button" className="book__scrim" aria-label={t('Close search results')} onClick={() => setResults([])}><X size={1} /></button>}
    </div>
  );
};

export default RequestServicePage;
