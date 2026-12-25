// Notifications and emails in each person's language.
const fs = require('fs');
const path = require('path');
const webpush = require('web-push');
const mongoose = require('mongoose');
const request = require('supertest');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/mechaspare-test';
process.env.PORT = '0';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
Object.assign(process.env, (({ publicKey, privateKey }) => ({ VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey }))(webpush.generateVAPIDKeys()));

const ur = require('../utils/messagesUr');
const { say, sayIssue, inLanguage, languageOf, firstName } = require('../utils/messages');
const mailer = require('../services/mailer');
const plain = (s) => s.replace(/[\u2066-\u2069\u200f]/g, '').replace(/\u00a0/g, ' ');
const blanks = (s) => (s.match(/\{\w+\}/g) || []).sort();

describe('texts', () => {
  // Every English text handed to say(), firstName() or sayIssue() in the server.
  const sources = ['routes', 'services', 'utils', 'socket'].flatMap((d) => fs.readdirSync(path.join(__dirname, '..', d)).filter((f) => f.endsWith('.js') && !f.startsWith('messages')).map((f) => path.join(d, f)));
  const used = sources.flatMap((file) => {
    const code = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    return [...code.matchAll(/\b(?:say|firstName|sayIssue)\(/g)].flatMap((m) => {
      let depth = 1; let i = m.index + m[0].length; const from = i;
      while (depth && i < code.length) { if (code[i] === '(') depth += 1; if (code[i] === ')') depth -= 1; i += 1; }
      return [...code.slice(from, i - 1).replace(/=== '\w+'/g, '').matchAll(/'([^'\n]*)'|"([^"\n]*)"/g)].map((s) => ({ file, text: s[1] ?? s[2] }));
    });
  }).filter(({ text }) => !['en-US', '../utils/messages'].includes(text));

  test('every message has its Urdu', () => {
    expect(used.length).toBeGreaterThan(100);
    expect(used.filter(({ text }) => !Object.hasOwn(ur, text))).toEqual([]);
  });

  test('the Urdu keeps the same blanks', () => {
    expect(Object.entries(ur).filter(([en, u]) => blanks(en).join() !== blanks(u).join()).map(([en]) => en)).toEqual([]);
  });

  test('blanks are filled, and people’s own words are left alone', () => {
    const m = say('{name} took the job for {price}. Watch them come to you on the map.', { name: firstName('', 'Your mechanic'), price: 'PKR 2,000' });
    expect(`${m}`).toBe('Your mechanic took the job for PKR 2,000. Watch them come to you on the map.');
    expect(plain(m.in('ur'))).toBe('آپ کا مکینک نے PKR 2,000 میں کام لے لیا ہے۔ انہیں نقشے پر آتا دیکھیں۔'.replace('آپ کا مکینک نے', `${ur['Your mechanic']} نے`));
    expect(inLanguage('Job done', 'ur')).toBe('Job done'); // a chat message that looks like one of ours
    expect(plain(sayIssue('Flat tyre: Job done', 'Job').in('ur'))).toBe(`${ur['Flat tyre']}: Job done`);
    expect(sayIssue('Flat tyre - needs help', 'Job').in('ur')).toBe(ur['Flat tyre']);
    expect(sayIssue(undefined, 'Job').in('en')).toBe('Job');
    expect(languageOf({ preferences: { language: 'fr' } })).toBe('en');
  });

  test('an Urdu email reads right to left, an English one is unchanged', () => {
    const parts = { subject: say('Reset your MechaSpare password'), heading: say('Choose a new password'), greeting: '<b>Ali</b>', lines: [[say('The reason: {reason}', { reason: 'Blurry photo' })]], button: { label: say('Choose a new password'), path: '/x' } };
    const u = mailer.letter('ur', parts);
    expect(plain(u.subject)).toBe(ur['Reset your MechaSpare password']);
    expect(u.html).toContain('dir="rtl"');
    expect(u.html).toContain(ur['Choose a new password']);
    expect(plain(u.html)).toContain('وجہ: Blurry photo');
    expect(u.html).not.toContain('<b>Ali</b>');
    const en = mailer.letter('en', parts);
    expect(en.subject).toBe('Reset your MechaSpare password');
    expect(en.html).toContain('<html lang="en" dir="ltr">');
    expect(en.html).not.toMatch(/[\u0600-\u06ff]/);
  });
});

describe('sending', () => {
  const { app } = require('../server');
  const User = require('../models/User');
  const PushSubscription = require('../models/PushSubscription');
  const push = require('../services/pushService');
  const auth = (u) => ({ Authorization: `Bearer ${jwt.sign({ userId: u._id }, process.env.JWT_SECRET)}` });
  let user;

  beforeAll(async () => {
    if (mongoose.connection.readyState !== 1) await mongoose.connect(process.env.MONGODB_URI);
    await User.deleteMany({ email: /@messages\.test$/ });
    user = await User.create({ name: 'Sana Khan', email: 'sana@messages.test', password: 'password123', phone: '03001234567' });
    await PushSubscription.create({ user: user._id, kind: 'web', key: 'https://push.example.test/sana', keys: { p256dh: 'x'.repeat(30), auth: 'y'.repeat(12) } });
  });
  afterAll(async () => { await PushSubscription.deleteMany({ user: user._id }); await User.deleteMany({ email: /@messages\.test$/ }); await mongoose.disconnect(); });
  afterEach(() => jest.restoreAllMocks());

  test('a notification follows the language the person picked', async () => {
    const sent = jest.spyOn(webpush, 'sendNotification').mockResolvedValue({});
    const note = { title: say('{name} has arrived', { name: 'Ali' }), body: [say('Give them your start code: {code}.', { code: 1234 })], url: '/' };
    const last = () => JSON.parse(sent.mock.calls.at(-1)[1]);
    await push.notifyUser(user._id, note);
    expect(last()).toMatchObject({ title: 'Ali has arrived', body: 'Give them your start code: 1234.' });

    expect((await request(app).put('/api/users/language').set(auth(user)).send({ language: 'fr' })).status).toBe(400);
    expect((await request(app).put('/api/users/language').send({ language: 'ur' })).status).toBe(401);
    await User.updateOne({ _id: user._id }, { $set: { 'preferences.notifications.sms': false } });
    expect((await request(app).put('/api/users/language').set(auth(user)).send({ language: 'ur' })).status).toBe(200);
    expect((await User.findById(user._id).lean()).preferences).toMatchObject({ language: 'ur', notifications: { sms: false, push: true } });

    await push.notifyUser(user._id, note);
    expect(plain(last().title)).toBe('Ali پہنچ گئے ہیں');
    expect(last().title[0]).toBe('\u200f'); // starts with an English name, but reads right to left
    expect(plain(last().body)).toBe('انہیں اپنا اسٹارٹ کوڈ دیں: 1234۔');
    await push.notifyUser(user._id, { title: 'x', body: 'ا'.repeat(400) });
    expect(last().body.length).toBe(180);
  });

  test('sign-up and password emails come in the language of the site', async () => {
    const mail = jest.spyOn(mailer, 'sendQuietly').mockResolvedValue(true);
    const signUp = (email, language) => request(app).post('/api/auth/register').send({ name: 'Bilal', email, password: 'password123', phone: '03001234568', language });
    expect((await signUp('ur@messages.test', 'ur')).status).toBe(201);
    expect(plain(mail.mock.calls[0][0].subject)).toBe(ur['Confirm your MechaSpare email']);
    expect((await signUp('odd@messages.test', { $ne: 1 })).status).toBe(201);
    expect(mail.mock.calls[1][0].subject).toBe('Confirm your MechaSpare email');
    await request(app).post('/api/auth/forgot-password').send({ email: 'ur@messages.test' });
    expect(mail.mock.calls[2][0]).toMatchObject({ to: 'ur@messages.test', validFor: 3600_000 });
    expect(plain(mail.mock.calls[2][0].subject)).toBe(ur['Reset your MechaSpare password']);
  });
});
