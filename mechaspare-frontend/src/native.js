// src/native.js
//
// Extras that only run inside the MechaSpare Android/iOS app (Capacitor).
// The app is this same website, so everything else is shared. Capacitor's
// native bridge exposes plugins on window.Capacitor, so no extra packages
// are bundled into the website.

const cap = typeof window !== 'undefined' ? window.Capacitor : undefined;
export const isNativeApp = !!(cap && cap.isNativePlatform && cap.isNativePlatform());

// Someone who chose "Look around first" isn't sent to the sign-in screen again.
const GUEST_KEY = 'mechaspare-guest';
export const isGuest = () => localStorage.getItem(GUEST_KEY) === 'true';
export const stayGuest = () => localStorage.setItem(GUEST_KEY, 'true');

const plugin = (name) => cap?.Plugins?.[name];

/** The Android app's build number, or 0 in a browser or on iOS. */
export const getAndroidBuild = async () => {
  if (!isNativeApp || cap.getPlatform?.() !== 'android') return 0;
  return Number((await plugin('App')?.getInfo?.())?.build) || 0;
};

export const setupNativeApp = ({ getTheme, subscribeTheme } = {}) => {
  if (!isNativeApp) return;
  document.documentElement.classList.add('native-app');
  // iOS draws the app edge to edge; CSS adds the notch / home-indicator spacing.
  if (cap.getPlatform?.() === 'ios') document.documentElement.classList.add('native-ios');

  // Android back button: go back a page; from the home screen, leave the app.
  const App = plugin('App');
  if (App?.addListener) {
    App.addListener('backButton', () => {
      const atRoot = window.location.pathname === '/' || window.history.length <= 1;
      if (atRoot) App.exitApp();
      else window.history.back();
    });
  }

  // Status bar follows the light/dark theme.
  const StatusBar = plugin('StatusBar');
  const applyTheme = (theme) => {
    if (!StatusBar) return;
    const dark = theme === 'dark';
    StatusBar.setStyle?.({ style: dark ? 'DARK' : 'LIGHT' }).catch?.(() => {});
    StatusBar.setBackgroundColor?.({ color: dark ? '#14181d' : '#ffffff' }).catch?.(() => {});
  };
  if (getTheme) applyTheme(getTheme());
  if (subscribeTheme) subscribeTheme(applyTheme);
};

const API_URL = process.env.REACT_APP_API_BASE_URL || 'http://localhost:5000/api';

/**
 * The mechanic's position keeps going to the customer with the screen off (Android app only;
 * android/.../LocationSharingService.java). It ends by itself when the server says the drive is over.
 */
export const shareWithScreenOff = ({ title, text }) => {
  const token = localStorage.getItem('token');
  if (token) plugin('LocationSharing')?.start?.({ url: `${API_URL}/mechanics/location`, token, title, text })?.catch?.(() => {});
};
export const stopSharing = () => { plugin('LocationSharing')?.stop?.()?.catch?.(() => {}); };
