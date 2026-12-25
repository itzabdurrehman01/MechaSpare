// src/components/UI/ConnectionBanner.js
// Tells people when their connection drops, and when it's back.

import React, { useEffect, useState } from 'react';
import { WifiOff, Wifi } from 'lucide-react';
import './ConnectionBanner.scss';
import { useT } from '../../i18n';

const ConnectionBanner = () => {
  const t = useT();
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [justBack, setJustBack] = useState(false);

  useEffect(() => {
    let timer;
    const goOffline = () => { setOnline(false); setJustBack(false); };
    const goOnline = () => {
      setOnline(true);
      setJustBack(true);
      clearTimeout(timer);
      timer = setTimeout(() => setJustBack(false), 3000);
    };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
      clearTimeout(timer);
    };
  }, []);

  if (online && !justBack) return null;
  return (
    <div className={`conn-banner ${online ? 'is-back' : 'is-off'}`} role="status" aria-live="polite">
      {online ? <Wifi size={16} /> : <WifiOff size={16} />}
      <span>{online ? t('You’re back online.') : t('You’re offline. Changes will go through once you reconnect.')}</span>
    </div>
  );
};

export default ConnectionBanner;
