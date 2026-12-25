// src/components/Booking/OfferTimer.js
// How long an offer still counts. Offers for another day last too long to count down.
import React, { useEffect, useRef, useState } from 'react';
import { Timer } from 'lucide-react';
import { useT } from '../../i18n';

/** The server says how many seconds are left; keep the moment it ends on this device's clock. */
export const untilOf = (seconds) => (seconds == null ? null : Date.now() + seconds * 1000);

const OfferTimer = ({ until, onEnd }) => {
  const t = useT();
  const [now, setNow] = useState(Date.now());
  const end = useRef(onEnd);
  end.current = onEnd;
  useEffect(() => {
    if (!until) return undefined;
    setNow(Date.now());
    const tick = setInterval(() => {
      setNow(Date.now());
      if (Date.now() < until) return;
      clearInterval(tick);
      end.current?.();
    }, 1000);
    return () => clearInterval(tick);
  }, [until]);

  const left = until ? Math.max(0, Math.ceil((until - now) / 1000)) : null;
  if (left == null || left > 3600) return null;
  const clock = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return <span className={`offer-timer ${left < 60 ? 'is-short' : ''}`} role="timer" aria-label={t('Offer ends in {time}', { time: clock })}><Timer size={14} aria-hidden="true" /> <span dir="ltr">{clock}</span></span>;
};

export default OfferTimer;
