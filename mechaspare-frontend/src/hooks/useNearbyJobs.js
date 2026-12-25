// src/hooks/useNearbyJobs.js
//
// The open requests around a mechanic, kept up to date: every change arrives over
// the live connection, and the list is loaded again after a lost connection, when
// the tab is looked at again, and now and then in case something was missed.
import { useCallback, useEffect, useRef, useState } from 'react';
import { bookingService } from '../services/bookingService';
import { untilOf } from '../components/Booking/OfferTimer';
import { useRealtime } from '../services/realtime';

const same = (a, b) => String(a) === String(b);

const useNearbyJobs = (online, radius = 25, { onBooked } = {}) => {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const offered = useRef(new Set()); // jobs waiting for the customer's answer
  const booked = useRef(onBooked);
  useEffect(() => { booked.current = onBooked; }, [onBooked]);

  const load = useCallback(async () => {
    try {
      const list = (await bookingService.availableJobs(radius)).map((j) => ({ ...j, until: untilOf(j.myBidSeconds) }));
      setJobs(list);
      setLoadError(null);
      // One we offered on is gone: did we get it while the connection was down?
      const gone = [...offered.current].filter((id) => !list.some((j) => same(j._id, id)));
      offered.current = new Set(list.filter((j) => j.myBidStatus === 'pending').map((j) => String(j._id)));
      if (gone.length && booked.current) {
        const active = await bookingService.activeJob().catch(() => null);
        if (active && gone.some((id) => same(id, active._id))) booked.current(active._id);
      }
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
    const look = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', look);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look); };
  }, [online, load]);

  const patch = useCallback((id, changes) => {
    if (changes.myBidStatus === 'pending') offered.current.add(String(id));
    setJobs((list) => list.map((j) => (same(j._id, id) ? { ...j, ...changes } : j)));
  }, []);
  const drop = useCallback((id) => {
    offered.current.delete(String(id));
    setJobs((list) => list.filter((j) => !same(j._id, id)));
  }, []);
  const put = (job) => {
    if (!online || !job) return;
    setJobs((list) => (list.some((j) => same(j._id, job._id)) ? list.map((j) => (same(j._id, job._id) ? { ...j, ...job, customer: job.customer || j.customer } : j)) : [job, ...list]));
  };

  useRealtime('connect', () => { if (online) load(); });
  useRealtime('new-job', put);
  useRealtime('job-updated', put);
  useRealtime('customer-counter', ({ serviceRequestId, price, secondsLeft }) => patch(serviceRequestId, { myCounter: price, until: untilOf(secondsLeft) }));
  useRealtime('job-taken', (p) => drop(p.serviceRequestId));
  useRealtime('job-removed', (p) => drop(p?.serviceRequestId || p?._id));
  useRealtime('offer-declined', (p) => drop(p.serviceRequestId));

  return { jobs, loading, loadError, load, patch, drop };
};

export default useNearbyJobs;
