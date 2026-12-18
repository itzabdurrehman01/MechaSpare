// src/hooks/useMechanicLocation.js
//
// While enabled, follows the device position and reports it to the backend
// (which forwards it to the customer of the job in progress). Updates are
// throttled: every `minSeconds` or after moving `minMetres`.

import { useEffect, useRef, useState } from 'react';
import { bookingService } from '../services/bookingService';

const metres = (a, b) => {
  if (!a || !b) return Infinity;
  const R = 6371000;
  const dLat = ((b[0] - a[0]) * Math.PI) / 180;
  const dLng = ((b[1] - a[1]) * Math.PI) / 180;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos((a[0] * Math.PI) / 180) * Math.cos((b[0] * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

const useMechanicLocation = (enabled, { minSeconds = 30, minMetres = 60, fallback = null } = {}) => {
  const [position, setPosition] = useState(fallback);
  const [denied, setDenied] = useState(false);
  const lastSent = useRef({ at: 0, pos: null });

  useEffect(() => { if (!position && fallback) setPosition(fallback); }, [fallback]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!enabled || !('geolocation' in navigator)) return undefined;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const pos = [p.coords.latitude, p.coords.longitude];
        setPosition(pos);
        setDenied(false);
        const { at, pos: prev } = lastSent.current;
        if (Date.now() - at > minSeconds * 1000 || metres(prev, pos) > minMetres) {
          lastSent.current = { at: Date.now(), pos };
          bookingService.updateLocation(pos[0], pos[1]).catch(() => {});
        }
      },
      () => setDenied(true),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled, minSeconds, minMetres]);

  return { position, denied };
};

export default useMechanicLocation;
