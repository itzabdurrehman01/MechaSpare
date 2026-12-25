// src/hooks/useLiveJob.js
//
// Keeps one job up to date for the tracking screens: status (socket events +
// a slow poll as fallback), the mechanic's live position and the road route
// from the mechanic to the customer.

import { useCallback, useEffect, useRef, useState } from 'react';
import { bookingService } from '../services/bookingService';
import { joinServiceRoom, useRealtime } from '../services/realtime';

const metres = (a, b) => {
  if (!a || !b) return Infinity;
  const R = 6371000;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a[0] * Math.PI) / 180) * Math.cos((b[0] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

const useLiveJob = (serviceId, { trackMechanic = true } = {}) => {
  const [job, setJob] = useState(null);
  const [error, setError] = useState(null);
  const [mechanicPos, setMechanicPos] = useState(null);
  const [route, setRoute] = useState(null);
  const lastRouteFrom = useRef(null);
  const lastRouteAt = useRef(0);

  const refresh = useCallback(async () => {
    try {
      const data = await bookingService.getStatus(serviceId);
      setJob(data);
      setError(null);
      const c = data?.mechanic?.user?.location?.coordinates;
      if (trackMechanic && Array.isArray(c) && c.length === 2) {
        setMechanicPos((p) => p || c.map(Number));
      }
    } catch (e) {
      setError(e.message);
    }
  }, [serviceId, trackMechanic]);

  useEffect(() => {
    if (!serviceId) return undefined;
    const leave = joinServiceRoom(serviceId);
    refresh();
    const poll = setInterval(refresh, 10000);
    return () => { clearInterval(poll); if (leave) leave(); };
  }, [serviceId, refresh]);

  useRealtime('service-status-updated', (p) => {
    if (p && String(p.serviceRequestId) === String(serviceId)) refresh();
  });
  useRealtime('service-updated', (p) => {
    if (p && String(p.serviceId) === String(serviceId)) refresh();
  });
  useRealtime('location-updated', (p) => {
    if (!trackMechanic || !p?.location || (p.serviceId && String(p.serviceId) !== String(serviceId))) return;
    const { lat, lng } = p.location;
    if (Number.isFinite(lat) && Number.isFinite(lng)) setMechanicPos([lat, lng]);
  });

  // Re-route when the mechanic has moved a bit, at most every 20 s.
  const target = job?.location?.coordinates;
  const routeFrom = trackMechanic ? mechanicPos : null;
  const active = job && ['accepted', 'on_the_way'].includes(job.status);
  useEffect(() => {
    if (!active || !routeFrom || !target) { if (!active) setRoute(null); return; }
    const moved = metres(lastRouteFrom.current, routeFrom);
    if (moved < 120 && Date.now() - lastRouteAt.current < 20000) return;
    lastRouteFrom.current = routeFrom;
    lastRouteAt.current = Date.now();
    bookingService.route(routeFrom, target).then(setRoute).catch(() => {});
  }, [active, routeFrom, target]);

  return { job, setJob, error, refresh, mechanicPos, setMechanicPos, route, setRoute };
};

export default useLiveJob;
