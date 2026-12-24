import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import 'react-datepicker/dist/react-datepicker.css';
import reportWebVitals from './reportWebVitals';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { ServiceProvider } from './contexts/ServiceContext';

// Import global styles
// Fonts ship with the site (no Google Fonts request): faster first paint, no font swap flash.
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import '@fontsource-variable/plus-jakarta-sans';
// Urdu (Nastaliq); only downloaded when Urdu text is on screen.
import '@fontsource/noto-nastaliq-urdu/400.css';
import '@fontsource/noto-nastaliq-urdu/700.css';
import './i18n';

import './assets/styles/index.scss';
import { setupNativeApp } from './native';
import { useThemeStore } from './stores/themeStore';
import { watchForCrashes } from './services/errorReports';
import { loadSite } from './stores/siteStore';

// Crash reporting (Sentry), only when REACT_APP_SENTRY_DSN is set at build time.
if (process.env.REACT_APP_SENTRY_DSN) {
  import('@sentry/react').then((Sentry) => {
    Sentry.init({
      dsn: process.env.REACT_APP_SENTRY_DSN,
      environment: process.env.NODE_ENV,
      release: process.env.REACT_APP_VERSION,
      tracesSampleRate: Number(process.env.REACT_APP_SENTRY_TRACES_SAMPLE_RATE || 0),
    });
    window.__sentry = Sentry;
  });
}

// No-op in browsers; inside the mobile app it wires up the back button and status bar.
setupNativeApp({
  getTheme: () => useThemeStore.getState().theme,
  subscribeTheme: (fn) => useThemeStore.subscribe((state) => fn(state.theme)),
});

watchForCrashes();
loadSite();

function initAnalytics() {
  const id = process.env.REACT_APP_GA_ID;
  if (!id) return;
  const script1 = document.createElement('script');
  script1.async = true;
  script1.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
  document.head.appendChild(script1);
  const script2 = document.createElement('script');
  script2.innerHTML = `window.dataLayer = window.dataLayer || []; function gtag(){dataLayer.push(arguments);} gtag('js', new Date()); gtag('config', '${id}');`;
  document.head.appendChild(script2);
}


initAnalytics();

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <BrowserRouter>
      <ToastProvider> {/* <-- Wrap AuthProvider */}
        <AuthProvider>
          <ServiceProvider>
            <App />
          </ServiceProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  </React.StrictMode>
);

reportWebVitals();
