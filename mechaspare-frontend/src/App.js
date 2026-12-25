// src/App.js

import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import AppRoutes from './routes/AppRoutes';
import AppUpdateBanner from './components/UI/AppUpdateBanner';
import Header from './components/UI/Header';
import Footer from './components/UI/Footer';
import PrivacyBanner from './components/UI/PrivacyBanner';
import ErrorBoundary from './components/Layout/ErrorBoundary';
import FloatingCartButton from './components/Cart/FloatingCartButton';
import ScrollToTop from './components/UI/ScrollToTop';
import ConnectionBanner from './components/UI/ConnectionBanner';

import { useThemeStore } from './stores/themeStore';
import { useT } from './i18n';
import { isNativeApp, isGuest } from './native';


function App() {
  const location = useLocation();
  const t = useT();
  const { theme } = useThemeStore();
  const navigate = useNavigate();

  // The phone app opens on Log in / Sign up until someone signs in or chooses to look around.
  React.useEffect(() => {
    if (isNativeApp && window.location.pathname === '/' && !localStorage.getItem('token') && !isGuest()) navigate('/auth', { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#14181d' : '#ffffff');
  }, [theme]);
  
  React.useEffect(() => {
    const seoMap = {
      '/': { title: 'MechaSpare | On-Demand Mechanic & Spare Parts', desc: 'Request a mechanic instantly, track service, and shop trusted spare parts with fast delivery.' },
      '/about': { title: 'About Us | MechaSpare', desc: 'Learn about MechaSpare’s mission to make roadside help and parts accessible and reliable.' },
      '/contact': { title: 'Contact Us | MechaSpare', desc: 'Get in touch with MechaSpare support for assistance, partnerships, or feedback.' },
      '/support': { title: 'Support & FAQ | MechaSpare', desc: 'Find answers to common questions and get help with services and orders.' },
      '/become-a-mechanic': { title: 'Become a mechanic | MechaSpare', desc: 'Apply to join MechaSpare as a mechanic. Send your CNIC, licence and a work demo, get approved, and take jobs near you.' },
      '/careers': { title: 'Careers | MechaSpare', desc: 'Join MechaSpare to build modern mobility services and customer-first experiences.' },
      '/download-app': { title: 'Download App | MechaSpare', desc: 'Install the MechaSpare app for instant roadside assistance and parts shopping.' },
      '/privacy': { title: 'Privacy Policy | MechaSpare', desc: 'Read how MechaSpare protects your data and respects your privacy.' },
      '/terms': { title: 'Terms of Service | MechaSpare', desc: 'Understand the terms and conditions for using MechaSpare services.' },
      '/cookie-policy': { title: 'Cookie Policy | MechaSpare', desc: 'Learn how cookies are used to improve your MechaSpare experience.' },
      '/smart-diagnostics': { title: 'Smart Diagnostics | MechaSpare', desc: 'Run smart diagnostics to identify vehicle issues and get recommended actions.' },
      '/spare-parts': { title: 'Shop Spare Parts | MechaSpare', desc: 'Browse trusted auto spare parts with ratings, compatibility, and fast delivery.' },
      '/auth': { title: 'Login / Sign Up | MechaSpare', desc: 'Access your MechaSpare account to manage services, orders, and preferences.' },
      '/request-service': { title: 'Request a Mechanic | MechaSpare', desc: 'Request on-demand mechanic assistance at your location with live tracking.' },
      '/history': { title: 'Service History | MechaSpare', desc: 'View past services, receipts, and ratings in your MechaSpare account.' },
      '/settings': { title: 'Settings | MechaSpare', desc: 'Manage preferences, notifications, and account settings.' },
      '/profile/wishlist': { title: 'Wishlist | MechaSpare', desc: 'Your saved spare parts and items for future purchase.' },
      '/cart': { title: 'Cart | MechaSpare', desc: 'Review items in your cart and proceed to checkout securely.' },
      '/checkout': { title: 'Checkout | MechaSpare', desc: 'Complete your order securely and get fast delivery.' }
    };
    const path = location.pathname;
    let meta = seoMap[path] || { title: 'MechaSpare', desc: 'On-Demand Mechanic & Spare Parts Platform' };
    if (path.startsWith('/spare-parts/')) {
      meta = { title: 'Product Details | MechaSpare', desc: 'View detailed specifications, compatibility, and reviews for selected spare parts.' };
    }
    if (path.startsWith('/track/')) {
      meta = { title: 'Track Service | MechaSpare', desc: 'Track your mechanic in real-time and view job status updates.' };
    }
    document.title = meta.title;
    const descTag = document.querySelector('meta[name="description"]');
    if (descTag) {
      descTag.setAttribute('content', meta.desc);
    }
    let canonical = document.querySelector('link[rel="canonical"]');
    const href = window.location.origin + path;
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.setAttribute('rel', 'canonical');
      document.head.appendChild(canonical);
    }
    canonical.setAttribute('href', href);
  }, [location.pathname]);
  
  const isHomePage = location.pathname === '/';
  const isMapPage = location.pathname.startsWith('/request-service') || location.pathname.startsWith('/track');
  
  const showFloatingCart = location.pathname.startsWith('/spare-parts');
  
  const isMechanicPortal = location.pathname.startsWith('/mechanic');
  const isAdminPortal = /^\/admin(\/|$)/.test(location.pathname) && location.pathname !== '/admin/login';
  const isPortal = isMechanicPortal || isAdminPortal;
  
  let mainClass = 'main-content'; // Default for most pages
  
  if (isHomePage) {
    mainClass = 'main-content-homepage';
  } else if (isMapPage) {
    mainClass = 'main-content-full';
  } else if (isPortal) {
    mainClass = 'main-content-portal';
  }

  return (
    <MotionConfig reducedMotion="user">
    <div className="app-container">
      <a href="#main-content" className="skip-link">{t('Skip to content')}</a>
      <ScrollToTop />
      {!isPortal && <Header />}
      {/* Route changes used to wait for a 0.4s exit animation before the next
          page could even start rendering. Now the new page renders at once
          with a cheap opacity fade. */}
      <main
        key={isAdminPortal ? 'admin-portal' : isMechanicPortal ? 'mechanic-portal' : location.pathname}
        id="main-content"
        tabIndex={-1}
        className={`${mainClass} route-enter`}
      >
        <ErrorBoundary>
          <AppRoutes />
        </ErrorBoundary>
      </main>
      
      {!isMapPage && !isPortal && <Footer />}
      <AppUpdateBanner />
      
      {showFloatingCart && <FloatingCartButton />}
      
      <PrivacyBanner />
      <ConnectionBanner />
    </div>
    </MotionConfig>
  );
}

export default App;
