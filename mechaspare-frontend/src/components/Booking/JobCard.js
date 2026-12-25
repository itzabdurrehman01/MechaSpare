// src/components/Booking/JobCard.js
// One request as a mechanic sees it: take the customer's price or send another.
import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { MapPin, Clock, Car, Users, Loader2, Navigation, AlertTriangle, Star, Truck, UserCheck, Zap, Signpost, House, Store } from 'lucide-react';
import { bookingService, pkr } from '../../services/bookingService';
import { resolveAssetUrl } from '../../services/sparePartsService';
import { useT } from '../../i18n';
import { issueText } from '../../i18n/issue';
import { fuelLabel, vehicleTypeLabel } from '../../config/requests';
import { VoicePlayer } from './VoiceNote';
import OfferTimer from './OfferTimer';
import PricePlate from '../Cards/PricePlate';
import './Booking.scss';
import '../../pages/mechanic/MechanicJobsPage.scss';

const ago = (date, t) => {
  const s = Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 1000));
  if (s < 60) return t('just now');
  if (s < 3600) return t('{n} min ago', { n: Math.round(s / 60) });
  return t('{n} h ago', { n: Math.round(s / 3600) });
};

const ETAS = [5, 10, 15, 20, 30, 45, 60, 90, 120];

const told = new Set(); // requests the customer already knows this mechanic has seen

const JobCard = ({ job, selected, onSelect = () => {}, onOffer, onSkip, onExpire, busy }) => {
  const t = useT();
  const [custom, setCustom] = useState('');
  const [editing, setEditing] = useState(false);
  const [eta, setEta] = useState(job.myEta || ''); // '' = worked out from the distance
  const waiting = job.myBidStatus === 'pending';
  const travels = job.place !== 'workshop' && !job.isScheduled;
  const counter = waiting && job.myCounter; // the customer's own price for this mechanic

  useEffect(() => {
    if (told.has(job._id)) return;
    told.add(job._id);
    bookingService.markSeen(job._id).catch(() => told.delete(job._id));
  }, [job._id]);

  const send = (amount) => { onOffer(job, amount, travels && eta ? Number(eta) : undefined); setEditing(false); setCustom(''); };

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
          {job.askedYou && <span className="req__booked">{t('This customer asked for you')}</span>}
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

      {job.voiceNote && <div onClick={(e) => e.stopPropagation()}><VoicePlayer url={job.voiceNote} /></div>}

      {job.customer?.warning && (
        <p className="req__careful"><AlertTriangle size={17} aria-hidden="true" /> <span>{job.customer.warning === 'fake'
          ? t('Be careful: another mechanic reported that nobody was at the car on an earlier request. Call the customer before you drive.')
          : t('Be careful: this customer cancelled late more than once in the last 30 days.')}</span></p>
      )}

      <ul className="req__facts">
        <li><Car size={14} /> {job.vehicle}{[job.vehicleKind && job.vehicleKind !== 'car' && t(vehicleTypeLabel(job.vehicleKind)), job.fuel && t(fuelLabel(job.fuel))].filter(Boolean).map((x) => `${t(',')} ${x}`).join('')}</li>
        <li><MapPin size={14} /> {job.location}</li>
        {job.landmark && <li><Signpost size={14} /> {job.landmark}</li>}
        {job.place === 'home' && <li><House size={14} /> {t('Visit at their home')}</li>}
        {job.place === 'workshop' && <li><Store size={14} /> {t('The customer comes to your workshop')}</li>}
        {job.tow && <li><Truck size={14} /> {t('Take it to {place}, about {km} km', { place: job.tow.address || t('the place on the map'), km: job.tow.km })}</li>}
        <li><Navigation size={14} /> {job.distance != null ? t('{km} km, about {min} min', { km: job.distance, min: job.eta }) : t('Distance unknown')}</li>
        <li><Clock size={14} /> {ago(job.createdAt, t)}</li>
        {job.customerRating && <li><Star size={14} /> {t(job.customerRating.count === 1 ? 'Customer rated {n} by {count} mechanic' : 'Customer rated {n} by {count} mechanics', { n: job.customerRating.average, count: job.customerRating.count })}</li>}
        {job.customer && <li><UserCheck size={14} /> {job.customer.finished === 0 ? t('First job with MechaSpare') : t(job.customer.finished === 1 ? 'Customer has {n} finished job' : 'Customer has {n} finished jobs', { n: job.customer.finished })}</li>}
        {job.offersCount > 0 && <li><Users size={14} /> {t(job.offersCount === 1 ? '{n} offer so far' : '{n} offers so far', { n: job.offersCount })}</li>}
      </ul>

      {job.autoAccept && !waiting && <p className="req__first"><Zap size={16} aria-hidden="true" /> {t('The first to accept this price gets the job straight away.')}</p>}
      {job.myBidStatus === 'expired' && <p className="req__answer">{t('Your offer of {price} ran out without an answer. You can offer again.', { price: pkr(job.myBid) })}</p>}

      {counter && !editing ? (
        <div className="req__actions" onClick={(e) => e.stopPropagation()}>
          <p className="req__answer">{t('You asked for {mine}. The customer offers you {price}.', { mine: pkr(job.myBid), price: pkr(counter) })} <OfferTimer until={job.until} onEnd={() => onExpire?.(job)} /></p>
          <button type="button" className="req__accept" disabled={busy} onClick={() => send(counter)}>
            {busy ? <Loader2 className="spin" size={18} /> : t('Take it for {price}', { price: pkr(counter) })}
          </button>
          <button type="button" className="req__other" disabled={busy} onClick={() => setEditing(true)}>{t('Send another price')}</button>
        </div>
      ) : waiting && !editing ? (
        <div className="req__waiting" onClick={(e) => e.stopPropagation()}>
          <span><Loader2 className="spin" size={15} /> {t('You offered {price}. Waiting for the customer.', { price: pkr(job.myBid) })}</span>
          <OfferTimer until={job.until} onEnd={() => onExpire?.(job)} />
          {job.customerOffer !== job.myBid && <button type="button" disabled={busy} onClick={() => send(job.customerOffer)}>{t('Take {price}', { price: pkr(job.customerOffer) })}</button>}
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
            <form onSubmit={(e) => { e.preventDefault(); if (Number(custom) >= job.customerOffer) send(Number(custom)); }}>
              <input
                inputMode="numeric"
                placeholder={t('Your price')}
                aria-label={t('Your price in PKR')}
                value={custom}
                onChange={(e) => setCustom(e.target.value.replace(/\D/g, ''))}
              />
              <button type="submit" disabled={busy || Number(custom) < job.customerOffer}>{t('Send')}</button>
            </form>
            {job.range && <p className="req__range">{t('Your price can be from {min} to {max}. A fair price is about {fair}.', { min: pkr(job.customerOffer), max: pkr(job.range.max), fair: pkr(job.range.fair) })}</p>}
          </div>}
          {travels && (
            <label className="req__eta">
              <span>{t('I can be there in')}</span>
              <select value={eta} onChange={(e) => setEta(e.target.value)}>
                <option value="">{job.eta != null ? t('about {n} min, by distance', { n: job.eta }) : t('Not sure yet')}</option>
                {ETAS.map((n) => <option key={n} value={n}>{t('{n} minutes', { n })}</option>)}
              </select>
            </label>
          )}
        </div>
      )}
      {onSkip && <button type="button" className="req__skip" onClick={(e) => { e.stopPropagation(); onSkip(job); }}>{waiting ? t('Take back my offer') : t('Skip this request')}</button>}
    </motion.li>
  );
};

export default JobCard;
