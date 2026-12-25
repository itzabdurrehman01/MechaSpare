// src/components/Layout/LiveRequests.js
//
// On every mechanic page: a new request nearby pops up the moment the customer
// sends it, and getting a job opens it with directions. The requests page has its
// own list, so there it only makes the sound.
import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { bookingService, pkr } from '../../services/bookingService';
import { useRealtime } from '../../services/realtime';
import { useMechanicStore } from '../../stores/mechanicStore';
import { useToast } from '../../contexts/ToastContext';
import useMechanicLocation from '../../hooks/useMechanicLocation';
import { useT } from '../../i18n';
import { beep } from '../../utils/beep';
import { untilOf } from '../Booking/OfferTimer';
import JobCard from '../Booking/JobCard';
import './LiveRequests.scss';

const LiveRequests = () => {
  const t = useT();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { showToast } = useToast();
  const { online, profile } = useMechanicStore();
  const onList = pathname === '/mechanic/jobs';
  const onJob = pathname.startsWith('/mechanic/job/');
  const [waiting, setWaiting] = useState([]); // newest first
  const [busy, setBusy] = useState(false);
  const seen = useRef(new Set());
  const job = waiting[0];
  const approved = profile?.verificationStatus === 'approved';

  // Requests go to mechanics by where they are, so keep that fresh on every page.
  // The requests and job pages do it themselves.
  useMechanicLocation(online && approved && !onList && !onJob, { minSeconds: 60, minMetres: 150 });

  const drop = (id) => setWaiting((list) => list.filter((j) => String(j._id) !== String(id)));
  useEffect(() => { if (onList || onJob || !online) setWaiting([]); }, [onList, onJob, online]);

  const popUp = async (next) => {
    if (onJob || await bookingService.activeJob().catch(() => null)) return; // already on a job
    setWaiting((list) => [next, ...list.filter((j) => String(j._id) !== String(next._id))]);
    beep();
  };

  useRealtime('new-job', (next) => {
    if (!online || !next || seen.current.has(String(next._id))) return;
    seen.current.add(String(next._id));
    if (!onList) { popUp(next); return; }
    beep();
    showToast(next.distance != null ? t('New request {km} km away: {price}', { km: next.distance, price: pkr(next.customerOffer) }) : t('New request nearby: {price}', { price: pkr(next.customerOffer) }), 'info');
  });
  useRealtime('customer-counter', async ({ serviceRequestId, price }) => {
    if (onList) { beep(); showToast(t('The customer offers you {price}', { price: pkr(price) }), 'info'); return; }
    const list = await bookingService.availableJobs(100).catch(() => []);
    const mine = list.find((j) => String(j._id) === String(serviceRequestId));
    if (mine) popUp({ ...mine, until: untilOf(mine.myBidSeconds) });
  });
  useRealtime('job-updated', (changed) => setWaiting((list) => list.map((j) => (String(j._id) === String(changed._id) ? { ...j, customerOffer: changed.customerOffer, offersCount: changed.offersCount } : j))));
  useRealtime('job-taken', (p) => drop(p.serviceRequestId));
  useRealtime('job-removed', (p) => drop(p?.serviceRequestId || p?._id));
  useRealtime('offer-declined', (p) => { drop(p.serviceRequestId); showToast('A customer chose another offer.', 'info'); });
  useRealtime('new-service-request', () => { beep(); showToast('A customer booked you. Open Overview to accept.', 'info'); });
  useRealtime('offer-accepted', ({ serviceRequestId, price }) => {
    setWaiting([]);
    beep();
    showToast(t('The job is yours for {price}. Head to the customer.', { price: pkr(price) }), 'success');
    navigate(`/mechanic/job/${serviceRequestId}`);
  });

  const skip = (target) => {
    drop(target._id);
    bookingService.skipJob(target._id).catch(() => {});
  };

  const offer = async (target, amount) => {
    setBusy(true);
    try {
      const res = await bookingService.makeOffer(target._id, amount);
      drop(target._id);
      if (res.booked) navigate(`/mechanic/job/${target._id}`);
      else showToast(res.message || 'Offer sent', 'success');
    } catch (e) {
      showToast(e.message, 'error');
      if (/no longer|not found|declined|another mechanic/i.test(e.message)) drop(target._id);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AnimatePresence>
      {job && (
        <motion.section
          key={job._id}
          className="live-req"
          role="alertdialog"
          aria-label={t(job.myCounter ? 'The customer answered your price' : 'New request near you')}
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 40 }}
          transition={{ duration: 0.22 }}
        >
          <header>
            <span className="live-req__dot" aria-hidden="true" />
            <h2>{t(job.myCounter ? 'The customer answered your price' : 'New request near you')}</h2>
            <button type="button" onClick={() => drop(job._id)} aria-label={t('Close')}><X size={20} /></button>
          </header>
          <ul><JobCard job={job} onOffer={offer} onSkip={skip} busy={busy || !approved} /></ul>
          <Link to="/mechanic/jobs">{waiting.length > 1 ? t('See all {n} new requests', { n: waiting.length }) : t('See it on the map')}</Link>
        </motion.section>
      )}
    </AnimatePresence>
  );
};

export default LiveRequests;
