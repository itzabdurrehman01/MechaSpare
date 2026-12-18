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
import './assets/styles/index.scss';
import { setupNativeApp } from './native';
import { useThemeStore } from './stores/themeStore';

// No-op in browsers; inside the mobile app it wires up the back button and status bar.
setupNativeApp({
  getTheme: () => useThemeStore.getState().theme,
  subscribeTheme: (fn) => useThemeStore.subscribe((state) => fn(state.theme)),
});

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
