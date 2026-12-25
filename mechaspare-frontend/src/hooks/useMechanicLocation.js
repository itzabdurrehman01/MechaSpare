// src/hooks/useMechanicLocation.js
//
// While enabled, follows the device position and reports it to the backend
// (which forwards it to the customer of the job in progress). Updates are
// throttled: every `minSeconds` or after moving `minMetres`.

import { useEffect, useRef, useState } from 'react';
import { bookingService } from '../services/bookingService';
import { metres } from '../utils/navigation';

const useMechanicLocation = (enabled, { minSeconds = 30, minMetres = 60, fallback = null } = {}) => {
  const [position, setPosition] = useState(fallback);
  const [denied, setDenied] = useState(false);
  const [live, setLive] = useState(false); // the position is from GPS, not the last saved one
  const lastSent = useRef({ at: 0, pos: null });

  useEffect(() => { if (!position && fallback) setPosition(fallback); }, [fallback]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!enabled || !('geolocation' in navigator)) return undefined;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        const pos = [p.coords.latitude, p.coords.longitude];
        setPosition(pos);
        setDenied(false);
        setLive(true);
        const { at, pos: prev } = lastSent.current;
        if (Date.now() - at > minSeconds * 1000 || metres(prev, pos) > minMetres) {
          lastSent.current = { at: Date.now(), pos };
          bookingService.updateLocation(pos[0], pos[1]).catch(() => {});
        }
      },
      (e) => { if (e.code === 1) setDenied(true); }, // 1: not allowed. A slow fix is tried again.
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled, minSeconds, minMetres]);

  return { position, denied, live };
};

export default useMechanicLocation;
