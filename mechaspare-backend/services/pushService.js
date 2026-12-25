// services/pushService.js
//
// Notifications that reach people when MechaSpare isn't open.
//
//   Browsers  - Web Push with VAPID keys (VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY).
//               Without them, development makes keys once and saves them to .env;
//               a live server makes them once and keeps them in the database.
//   Android   - Firebase Cloud Messaging HTTP v1. Set FCM_SERVICE_ACCOUNT to the
//               service-account JSON file path (or the JSON itself).
//   iPhone    - Apple Push Notification service. Set APNS_KEY (path to the .p8
//               key, or its contents), APNS_KEY_ID, APNS_TEAM_ID, APNS_BUNDLE_ID
//               (com.mechaspare.app) and APNS_SANDBOX=true for development builds.
//
// Any channel without keys is skipped quietly; sending never throws.

const fs = require('fs');
const path = require('path');
const http2 = require('http2');
const jwt = require('jsonwebtoken');
const webpush = require('web-push');
const PushSubscription = require('../models/PushSubscription');
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const { inLanguage, languageOf, startRight } = require('../utils/messages');

const MAX_DEVICES_PER_USER = 10;
let log = console;

// ---------- Web Push (browsers) ----------
let webReady = false;
let vapidPublicKey = null;

const saveToEnvFile = (vars) => {
  const file = path.join(__dirname, '..', '.env');
  const lines = Object.entries(vars).map(([k, v]) => `${k}=${v}`).join('\n');
  fs.appendFileSync(file, `\n# Web Push keys, generated ${new Date().toISOString().slice(0, 10)}. Keep the private key secret.\n${lines}\n`);
};

const setupWebPush = () => {
  let pub = process.env.VAPID_PUBLIC_KEY;
  let priv = process.env.VAPID_PRIVATE_KEY;
  if ((!pub || !priv) && process.env.NODE_ENV !== 'production' && process.env.NODE_ENV !== 'test') {
    const keys = webpush.generateVAPIDKeys();
    pub = keys.publicKey;
    priv = keys.privateKey;
    process.env.VAPID_PUBLIC_KEY = pub;
    process.env.VAPID_PRIVATE_KEY = priv;
    try {
      saveToEnvFile({ VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv });
      log.info('Generated Web Push (VAPID) keys and saved them to .env');
    } catch (err) {
      log.warn(`Generated Web Push keys but could not save them to .env: ${err.message}`);
    }
  }
  if (!pub || !priv) {
    if (process.env.NODE_ENV === 'production') useDatabaseKeys();
    return;
  }
  startWebPush(pub, priv);
};

const startWebPush = (pub, priv) => {
  // Push services want a way to reach whoever sends: an email or the website.
  const site = (process.env.FRONTEND_URL || '').split(',')[0].trim();
  const subject = process.env.VAPID_SUBJECT || (site.startsWith('https://') ? site : 'mailto:admin@localhost.localdomain');
  webpush.setVapidDetails(subject, pub, priv);
  vapidPublicKey = pub;
  webReady = true;
};

// The first server to start makes the keys; every later one reads the same pair,
// because browsers that turned notifications on are tied to it.
const useDatabaseKeys = () => {
  const load = async () => {
    try {
      const ServerKey = require('../models/ServerKey');
      await ServerKey.init(); // the unique index stops two servers making a pair each
      let keys = await ServerKey.findOne({ name: 'web-push' }).select('+privateKey').lean();
      if (!keys) {
        await ServerKey.create({ name: 'web-push', ...webpush.generateVAPIDKeys() }).catch((err) => { if (err.code !== 11000) throw err; });
        keys = await ServerKey.findOne({ name: 'web-push' }).select('+privateKey').lean();
      }
      startWebPush(keys.publicKey, keys.privateKey);
      log.info('Push notifications: browsers on (keys kept in the database)');
    } catch (err) {
      log.warn(`Web Push is off: ${err.message}`);
    }
  };
  const db = require('mongoose').connection;
  if (db.readyState === 1) load(); else db.once('connected', load);
};

// ---------- Firebase Cloud Messaging (Android app) ----------
let fcmAccount = null;
let fcmToken = null; // { token, expiresAt }

// Copying a key between hosts' settings pages can escape its quotes and turn the
// \n inside the private key into real line breaks. Put both back.
const repairJson = (text) => text.replace(/\\"/g, '"')
  .replace(/"(?:[^"\\]|\\[\s\S])*"/g, (str) => str.replace(/\\?\r?\n/g, '\\n'));

const loadJsonSetting = (value) => {
  if (!value) return null;
  const text = value.trim().startsWith('{') ? value : fs.readFileSync(path.resolve(value), 'utf8');
  try { return JSON.parse(text); } catch { return JSON.parse(repairJson(text)); }
};

const setupFcm = () => {
  try {
    fcmAccount = loadJsonSetting(process.env.FCM_SERVICE_ACCOUNT);
  } catch (err) {
    log.warn(`Android push is off: FCM_SERVICE_ACCOUNT could not be read (${err.message})`);
  }
};

const fcmAccessToken = async () => {
  if (fcmToken && fcmToken.expiresAt > Date.now() + 60_000) return fcmToken.token;
  const now = Math.floor(Date.now() / 1000);
  const assertion = jwt.sign({
    iss: fcmAccount.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: fcmAccount.token_uri || 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600
  }, fcmAccount.private_key, { algorithm: 'RS256' });
  const res = await fetch(fcmAccount.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion })
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error_description || data.error || `token request failed (${res.status})`);
  fcmToken = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return fcmToken.token;
};

// Returns 'ok' | 'gone' (token no longer valid) | 'error'
const sendFcm = async (token, n) => {
  const res = await fetch(`https://fcm.googleapis.com/v1/projects/${fcmAccount.project_id}/messages:send`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await fcmAccessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: {
        token,
        notification: { title: n.title, body: n.body },
        data: { url: n.url || '/', tag: n.tag || '' },
        android: { priority: 'high', notification: { tag: n.tag || undefined, sound: 'default' } }
      }
    })
  });
  if (res.ok) return 'ok';
  const data = await res.json().catch(() => ({}));
  const code = data.error?.details?.find((d) => d.errorCode)?.errorCode || data.error?.status;
  if (res.status === 404 || code === 'UNREGISTERED' || code === 'INVALID_ARGUMENT') return 'gone';
  log.warn(`Android push failed: ${res.status} ${code || ''}`);
  return 'error';
};

// ---------- Apple Push Notification service (iPhone app) ----------
let apns = null; // { key, keyId, teamId, bundleId, host }
let apnsJwt = null; // { token, issuedAt }

const setupApns = () => {
  const { APNS_KEY, APNS_KEY_ID, APNS_TEAM_ID, APNS_BUNDLE_ID } = process.env;
  if (!APNS_KEY || !APNS_KEY_ID || !APNS_TEAM_ID) return;
  try {
    const key = APNS_KEY.includes('BEGIN PRIVATE KEY') ? APNS_KEY.replace(/\\n/g, '\n') : fs.readFileSync(path.resolve(APNS_KEY), 'utf8');
    apns = {
      key,
      keyId: APNS_KEY_ID,
      teamId: APNS_TEAM_ID,
      bundleId: APNS_BUNDLE_ID || 'com.mechaspare.app',
      host: process.env.APNS_SANDBOX === 'true' ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com'
    };
  } catch (err) {
    log.warn(`iPhone push is off: APNS_KEY could not be read (${err.message})`);
  }
};

const apnsBearer = () => {
  // Apple accepts a token for up to an hour; refresh after 50 minutes.
  if (apnsJwt && Date.now() - apnsJwt.issuedAt < 50 * 60_000) return apnsJwt.token;
  const token = jwt.sign({ iss: apns.teamId }, apns.key, { algorithm: 'ES256', keyid: apns.keyId });
  apnsJwt = { token, issuedAt: Date.now() };
  return token;
};

const sendApns = (deviceToken, n) => new Promise((resolve) => {
  let client;
  try {
    client = http2.connect(apns.host);
  } catch (err) {
    log.warn(`iPhone push failed: ${err.message}`);
    resolve('error');
    return;
  }
  client.on('error', (err) => { log.warn(`iPhone push failed: ${err.message}`); resolve('error'); });
  const req = client.request({
    ':method': 'POST',
    ':path': `/3/device/${deviceToken}`,
    authorization: `bearer ${apnsBearer()}`,
    'apns-topic': apns.bundleId,
    'apns-push-type': 'alert',
    'apns-priority': '10',
    ...(n.tag ? { 'apns-collapse-id': n.tag.slice(0, 64) } : {})
  });
  let status = 0;
  let body = '';
  req.on('response', (h) => { status = h[':status']; });
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    client.close();
    if (status === 200) return resolve('ok');
    const reason = (() => { try { return JSON.parse(body).reason; } catch { return ''; } })();
    if (status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered') return resolve('gone');
    log.warn(`iPhone push failed: ${status} ${reason}`);
    return resolve('error');
  });
  req.end(JSON.stringify({
    aps: { alert: { title: n.title, body: n.body }, sound: 'default', ...(n.tag ? { 'thread-id': n.tag } : {}) },
    url: n.url || '/'
  }));
});

// ---------- Public API ----------

const init = (logger = console) => {
  log = logger;
  setupWebPush();
  setupFcm();
  setupApns();
  log.info(`Push notifications: browsers ${webReady ? 'on' : 'off'}, Android ${fcmAccount ? 'on' : 'off'}, iPhone ${apns ? 'on' : 'off'}`);
};

const status = () => ({ web: webReady, android: !!fcmAccount, ios: !!apns });
const getVapidPublicKey = () => vapidPublicKey;

// Save (or move to this user) a device's subscription.
const subscribe = async (userId, { kind, subscription, token, userAgent }) => {
  let doc;
  if (kind === 'web') {
    doc = { kind, key: subscription.endpoint, keys: subscription.keys };
  } else {
    doc = { kind, key: token, keys: undefined };
  }
  const saved = await PushSubscription.findOneAndUpdate(
    { key: doc.key },
    { $set: { ...doc, user: userId, userAgent: userAgent?.slice(0, 300), failures: 0 } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  );
  // Keep the newest few devices per person.
  const extra = await PushSubscription.find({ user: userId }).sort({ updatedAt: -1 }).skip(MAX_DEVICES_PER_USER).select('_id');
  if (extra.length) await PushSubscription.deleteMany({ _id: { $in: extra.map((e) => e._id) } });
  return saved;
};

const unsubscribe = (userId, key) => PushSubscription.deleteOne({ user: userId, key });

const sendOne = async (sub, n) => {
  if (sub.kind === 'web') {
    if (!webReady) return 'skip';
    try {
      await webpush.sendNotification(
        { endpoint: sub.key, keys: sub.keys },
        JSON.stringify({ title: n.title, body: n.body, url: n.url || '/', tag: n.tag }),
        { TTL: n.ttl ?? 3600, urgency: n.urgency || 'high', topic: n.tag ? n.tag.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32) : undefined }
      );
      return 'ok';
    } catch (err) {
      if (err.statusCode === 404 || err.statusCode === 410) return 'gone';
      log.warn(`Browser push failed: ${err.statusCode || ''} ${err.body || err.message}`);
      return 'error';
    }
  }
  if (sub.kind === 'fcm') return fcmAccount ? sendFcm(sub.key, n).catch(() => 'error') : 'skip';
  if (sub.kind === 'apns') return apns ? sendApns(sub.key, n) : 'skip';
  return 'skip';
};

/**
 * Notify a person on every device they turned notifications on for.
 * n = { title, body, url, tag }  -  tag groups updates so they replace each other.
 * title and body made with say() arrive in that person's language; body may be a list of sentences.
 * Never throws; returns how many devices accepted it.
 */
const notifyUser = async (userId, n) => {
  try {
    if (!userId) return 0;
    const user = await User.findById(userId).select('preferences isActive').lean();
    if (!user || user.isActive === false || user.preferences?.notifications?.push === false) return 0;
    const lang = languageOf(user);
    const text = (t) => { const s = startRight(inLanguage(t, lang) || ''); return s.length > 180 ? `${s.slice(0, 179)}…` : s; };
    const message = { ...n, title: text(n.title), body: text(n.body) };
    const subs = await PushSubscription.find({ user: userId });
    let delivered = 0;
    await Promise.all(subs.map(async (sub) => {
      const result = await sendOne(sub, message);
      if (result === 'ok') {
        delivered += 1;
        await PushSubscription.updateOne({ _id: sub._id }, { $set: { lastSuccessAt: new Date(), failures: 0 } });
      } else if (result === 'gone') {
        await PushSubscription.deleteOne({ _id: sub._id });
      } else if (result === 'error') {
        const failed = await PushSubscription.findOneAndUpdate({ _id: sub._id }, { $inc: { failures: 1 } }, { returnDocument: 'after' });
        if (failed && failed.failures >= 10) await PushSubscription.deleteOne({ _id: sub._id });
      }
    }));
    return delivered;
  } catch (err) {
    log.warn(`Push notification skipped: ${err.message}`);
    return 0;
  }
};

// Mechanic profiles and users are separate documents.
const notifyMechanic = async (mechanicId, n) => {
  try {
    const m = await Mechanic.findById(mechanicId).select('user').lean();
    return m ? notifyUser(m.user, n) : 0;
  } catch {
    return 0;
  }
};

// Fire-and-forget helpers for routes: never delay or fail a request.
const toUser = (userId, n) => { notifyUser(userId, n); };
const toMechanic = (mechanicId, n) => { notifyMechanic(mechanicId, n); };

module.exports = {
  init,
  status,
  getVapidPublicKey,
  subscribe,
  unsubscribe,
  notifyUser,
  notifyMechanic,
  toUser,
  toMechanic,
  loadJsonSetting
};
