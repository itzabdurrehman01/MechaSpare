// src/services/notifications.js
//
// Turns on notifications for this device so offers, your mechanic's progress,
// new jobs and order updates reach you when MechaSpare isn't open.
//   Website     - Web Push through public/push-sw.js
//   Android app - Firebase Cloud Messaging (when the app is built with Firebase)
//   iPhone app  - Apple Push Notification service (when built with push enabled)

import api from './apiService';

const cap = typeof window !== 'undefined' ? window.Capacitor : undefined;
const isNative = !!(cap && cap.isNativePlatform && cap.isNativePlatform());
const platform = isNative ? cap.getPlatform() : 'web';
const NativePush = cap?.Plugins?.PushNotifications;
// The apps only ask for push when they were built with the platform's push setup.
const nativeEnabled = (platform === 'android' && process.env.REACT_APP_PUSH_ANDROID === 'true')
  || (platform === 'ios' && process.env.REACT_APP_PUSH_IOS === 'true');

const DEVICE_KEY = 'mechaspare-push-device'; // { kind, key }

const b64ToUint8 = (b64) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

const remember = (device) => localStorage.setItem(DEVICE_KEY, JSON.stringify(device));
const remembered = () => { try { return JSON.parse(localStorage.getItem(DEVICE_KEY)); } catch { return null; } };

const webSupported = () => typeof window !== 'undefined'
  && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  && window.isSecureContext;

/** 'unsupported' | 'denied' | 'off' | 'on' */
export const notificationState = async () => {
  if (isNative) {
    if (!nativeEnabled || !NativePush) return 'unsupported';
    const { receive } = await NativePush.checkPermissions();
    if (receive === 'denied') return 'denied';
    return receive === 'granted' && remembered() ? 'on' : 'off';
  }
  if (!webSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = reg && await reg.pushManager.getSubscription();
  return Notification.permission === 'granted' && sub ? 'on' : 'off';
};

const enableWeb = async () => {
  const { data: config } = await api.get('/push/config');
  if (!config.web || !config.vapidPublicKey) throw new Error('Notifications aren’t set up on the server yet.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('Notifications are blocked. Allow them for this site in your browser settings.');
  const reg = await navigator.serviceWorker.register('/push-sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  const key = b64ToUint8(config.vapidPublicKey);
  // A subscription made with an old server key has to be replaced.
  if (sub && sub.options?.applicationServerKey) {
    const old = new Uint8Array(sub.options.applicationServerKey);
    if (old.length !== key.length || old.some((v, i) => v !== key[i])) { await sub.unsubscribe(); sub = null; }
  }
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  const json = sub.toJSON();
  await api.post('/push/subscribe', { kind: 'web', subscription: { endpoint: json.endpoint, keys: json.keys } });
  remember({ kind: 'web', key: json.endpoint });
};

let nativeListeners = false;
const enableNative = async () => {
  let { receive } = await NativePush.checkPermissions();
  if (receive === 'prompt' || receive === 'prompt-with-rationale') ({ receive } = await NativePush.requestPermissions());
  if (receive !== 'granted') throw new Error('Notifications are off for MechaSpare. Turn them on in your phone’s settings.');
  const kind = platform === 'ios' ? 'apns' : 'fcm';
  const token = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Could not register this phone for notifications.')), 15000);
    NativePush.addListener('registration', ({ value }) => { clearTimeout(timer); resolve(value); });
    NativePush.addListener('registrationError', (e) => { clearTimeout(timer); reject(new Error(e?.error || 'Could not register this phone for notifications.')); });
    NativePush.register();
  });
  await api.post('/push/subscribe', { kind, token });
  remember({ kind, key: token });
  if (!nativeListeners) {
    nativeListeners = true;
    // Tapping a notification opens the page it is about.
    NativePush.addListener('pushNotificationActionPerformed', ({ notification }) => {
      const url = notification?.data?.url;
      if (url && url.startsWith('/')) window.location.assign(url);
    });
  }
};

/** Ask permission (if needed) and register this device. Throws with a readable message. */
export const enableNotifications = () => (isNative ? enableNative() : enableWeb());

/** Stop notifications on this device. */
export const disableNotifications = async () => {
  const device = remembered();
  if (device) await api.post('/push/unsubscribe', { key: device.key }).catch(() => {});
  localStorage.removeItem(DEVICE_KEY);
  if (!isNative && webSupported()) {
    const reg = await navigator.serviceWorker.getRegistration('/');
    const sub = reg && await reg.pushManager.getSubscription();
    if (sub) await sub.unsubscribe();
  }
};

/** On log out: stop sending this person's notifications to this device. */
export const forgetThisDevice = (token) => {
  const device = remembered();
  localStorage.removeItem(DEVICE_KEY);
  if (!device || !token) return;
  api.post('/push/unsubscribe', { key: device.key }, { headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
};

/** After sign-in: if this device already allowed notifications, link it to the signed-in person. */
export const resyncNotifications = async () => {
  try {
    if ((await notificationState()) === 'off' && (isNative
      ? (await NativePush.checkPermissions()).receive === 'granted'
      : Notification.permission === 'granted')) {
      await enableNotifications();
    } else if ((await notificationState()) === 'on') {
      await enableNotifications(); // refreshes the server record (tokens can change)
    }
  } catch { /* quiet: the settings screen shows the state */ }
};

export const sendTestNotification = async () => (await api.post('/push/test')).data.delivered;
