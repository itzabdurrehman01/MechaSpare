// src/components/UI/PrivacyBanner.js

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Link } from 'react-router-dom';
import Button from './Button';
import './PrivacyBanner.scss';

const PrivacyBanner = () => {
  const [isVisible, setIsVisible] = useState(false);

  // When the component loads, check if the user has already given consent.
  useEffect(() => {
    const consent = localStorage.getItem('cookie_consent');
    if (!consent) {
      // If no consent is found in localStorage, show the banner.
      setIsVisible(true);
    }
  }, []);

  const handleAccept = () => {
    // When the user accepts, save their choice in localStorage.
    localStorage.setItem('cookie_consent', 'true');
    // Hide the banner with an animation.
    setIsVisible(false);
  };

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          className="privacy-banner"
          initial={{ y: "100%" }}
          animate={{ y: 0 }}
          exit={{ y: "100%" }}
          transition={{ type: "spring", stiffness: 300, damping: 30 }}
        >
          <div className="privacy-content">
            <h4>Privacy Settings</h4>
            <p>
              Cookies help our website to function properly. They also help us to improve your online experience and personalise marketing content. Find out more in our{' '}
              <Link to="/cookie-policy">Cookie Policy</Link>.
            </p>
          </div>
          <div className="privacy-actions">
            <Button variant="outline" onClick={handleAccept}>Show Options</Button>
            <Button variant="secondary" onClick={handleAccept}>Accept Essential</Button>
            <Button variant="success" onClick={handleAccept}>Accept All</Button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default PrivacyBanner;