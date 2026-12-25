// src/components/UI/PrivacyBanner.js
// A short note on the first visit. The site only stores what it needs to work,
// so there is nothing to choose. The phone app doesn't show it.

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link, useLocation } from 'react-router-dom';
import Button from './Button';
import { isNativeApp } from '../../native';
import { useT } from '../../i18n';
import './PrivacyBanner.scss';

// On small phones it would cover the sign-in buttons; it shows on the next page instead.
const SIGN_IN_PAGES = /^\/(auth|admin\/login|reset-password)/;

const PrivacyBanner = () => {
  const t = useT();
  const { pathname } = useLocation();
  const [isVisible, setIsVisible] = useState(() => !isNativeApp && !localStorage.getItem('cookie_consent'));

  const close = () => {
    localStorage.setItem('cookie_consent', 'true');
    setIsVisible(false);
  };

  return (
    <AnimatePresence>
      {isVisible && !SIGN_IN_PAGES.test(pathname) && (
        <motion.div
          className="privacy-banner"
          role="region"
          aria-label={t('Privacy')}
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          transition={{ duration: 0.22 }}
        >
          <p>{t('We only save your sign-in, cart and settings on this device. No advertising cookies.')}{' '}<Link to="/cookie-policy">{t('Cookie policy')}</Link></p>
          <Button variant="secondary" onClick={close}>{t('OK')}</Button>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default PrivacyBanner;
