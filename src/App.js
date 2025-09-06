// src/App.js

import React from 'react';
import { useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import AppRoutes from './routes/AppRoutes';
import Header from './components/UI/Header';
import Footer from './components/UI/Footer';
import PrivacyBanner from './components/UI/PrivacyBanner';
import ErrorBoundary from './components/Layout/ErrorBoundary';
import FloatingCartButton from './components/Cart/FloatingCartButton'; // <-- IMPORT THE NEW COMPONENT

const pageVariants = {
    initial: { opacity: 0, x: -50 },
    in: { opacity: 1, x: 0 },
    out: { opacity: 0, x: 50 },
};

const pageTransition = {
    type: "tween",
    ease: "anticipate",
    duration: 0.4
};

function App() {
  const location = useLocation();
  
  const isHomePage = location.pathname === '/';
  const isMapPage = location.pathname.startsWith('/request-service') || location.pathname.startsWith('/track');
  
  // --- THIS IS THE NEW LOGIC ---
  // Determine if the floating cart button should be visible on the current page.
  const showFloatingCart = location.pathname.startsWith('/spare-parts');
  
   const isMechanicPortal = location.pathname.startsWith('/mechanic');
  
  // New, corrected code for App.js
let mainClass = 'main-content'; // Default for most pages
  
if (isHomePage) {
  mainClass = 'main-content-homepage';
} else if (isMapPage) {
  mainClass = 'main-content-full';
} else if (isMechanicPortal) {
  // --- THIS IS THE FIX ---
  // When a mechanic is in their portal, we use a class that has NO padding.
  mainClass = 'main-content-portal';
}

  return (
    <div className="app-container">
      {/* --- RENDER HEADER CONDITIONALLY --- */}
      {!isMechanicPortal && <Header />}
      <AnimatePresence mode="wait">
        <motion.main
          key={location.pathname}
          className={mainClass}
          variants={pageVariants}
          initial="initial"
          animate="in"
          exit="out"
          transition={pageTransition}
        >
          <ErrorBoundary>
            <AppRoutes />
          </ErrorBoundary>
        </motion.main>
      </AnimatePresence>
      
      {!isMapPage && !isMechanicPortal && <Footer />}
      
      {/* --- ADD THE FLOATING BUTTON CONDITIONALLY --- */}
      {showFloatingCart && <FloatingCartButton />}
      
      <PrivacyBanner />
    </div>
  );
}

export default App;