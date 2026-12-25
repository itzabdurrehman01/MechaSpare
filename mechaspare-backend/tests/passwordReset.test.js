// Forgotten password: the emailed code and link, their limits, and signing out old devices.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/mechaspare-test';
process.env.PORT = '0';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { app } = require('../server');
const User = require('../models/User');
const mailer = require('../services/mailer');

const email = 'reset@reset.test';
const post = (path, data) => request(app).post(`/api/auth/${path}`).send(data);
const login = (password) => post('login', { email, password });
const me = (token) => request(app).get('/api/auth/me').set({ Authorization: `Bearer ${token}` });
let mails;
const ask = async (to = email) => {
  const res = await post('forgot-password', { email: to });
  const html = mails.mock.calls.at(-1)?.[0].html || '';
  return { res, code: html.match(/>(\d{6})</)?.[1], token: html.match(/token=([0-9a-f]+)/)?.[1] };
};
const minutesPass = (n) => User.updateOne({ email }, [{ $set: { resetPasswordExpire: { $subtract: ['$resetPasswordExpire', n * 60_000] } } }], { updatePipeline: true });

beforeAll(async () => { if (mongoose.connection.readyState !== 1) await mongoose.connect(process.env.MONGODB_URI); });
beforeEach(async () => {
  mails = jest.spyOn(mailer, 'sendQuietly').mockResolvedValue(true);
  await User.deleteMany({ email: /@reset\.test$/ });
  await User.create({ name: 'Reset Me', email, password: 'old-password', phone: '03001234567' });
});
afterEach(() => jest.restoreAllMocks());
afterAll(async () => { await User.deleteMany({ email: /@reset\.test$/ }); await mongoose.disconnect(); });

test('the code sets a new password once, and signs out devices from before', async () => {
  const { _id } = await User.findOne({ email });
  const old = jwt.sign({ userId: _id, iat: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_SECRET);
  expect((await me(old)).status).toBe(200);
  const { res, code, token } = await ask(' Reset@Reset.test ');
  expect(res.status).toBe(200);
  const saved = await User.findOne({ email }).select('+resetPasswordCode').lean();
  expect([saved.resetPasswordToken, saved.resetPasswordCode]).not.toEqual(expect.arrayContaining([token]));
  expect(saved.resetPasswordCode).not.toContain(code);

  expect((await post('reset-password', { email, code, password: 'short' })).status).toBe(400);
  expect((await post('reset-password', { email, code, password: 'new-password' })).status).toBe(200);
  expect((await login('old-password')).status).toBe(401);
  const again = await login('new-password');
  expect(again.status).toBe(200);
  expect((await me(old)).body.message).toMatch(/password was changed/);
  expect((await me(again.body.token)).status).toBe(200);
  expect((await post('reset-password', { email, code, password: 'third-password' })).status).toBe(400);
  expect((await post('reset-password', { token, password: 'third-password' })).status).toBe(400);
});

test('the link works too, until an hour has passed', async () => {
  const first = await ask();
  await minutesPass(61);
  expect((await post('reset-password', { token: first.token, password: 'new-password' })).status).toBe(400);
  const { token } = await ask();
  expect((await post('reset-password', { token, password: 'new-password' })).status).toBe(200);
  expect((await login('new-password')).status).toBe(200);
});

test('five wrong codes stop the code, asking again gives no more guesses, and the link still works', async () => {
  const { code } = await ask();
  const wrong = code === '000000' ? '000001' : '000000';
  const tries = await Promise.all(Array.from({ length: 6 }, () => post('reset-password', { email, code: wrong, password: 'new-password' })));
  expect(tries.every((r) => r.status === 400)).toBe(true);
  await minutesPass(2);
  const next = await ask();
  expect(next.code).toBeDefined();
  expect((await post('reset-password', { email, code: next.code, password: 'new-password' })).status).toBe(400);
  expect((await post('reset-password', { token: next.token, password: 'new-password' })).status).toBe(200);
});

test('pressing twice sends one email, and unknown or closed accounts get the same answer', async () => {
  const known = await ask();
  await ask();
  expect(mails).toHaveBeenCalledTimes(1);
  const unknown = await post('forgot-password', { email: 'nobody@reset.test' });
  expect(unknown.body).toEqual(known.res.body);
  await User.updateOne({ email }, { $set: { isActive: false }, $unset: { resetPasswordExpire: 1 } });
  expect((await post('forgot-password', { email })).body).toEqual(known.res.body);
  expect(mails).toHaveBeenCalledTimes(1);
  expect((await post('reset-password', { email: { $ne: '' }, code: '123456', password: 'new-password' })).status).toBe(400);
  expect((await post('reset-password', { token: { $ne: '' }, password: 'new-password' })).status).toBe(400);
});

test('changing the password in Settings keeps this device signed in', async () => {
  const { _id } = await User.findOne({ email });
  const old = jwt.sign({ userId: _id, iat: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_SECRET);
  const res = await request(app).put('/api/auth/change-password').set({ Authorization: `Bearer ${old}` }).send({ currentPassword: 'old-password', newPassword: 'new-password' });
  expect(res.status).toBe(200);
  expect((await me(old)).status).toBe(401);
  expect((await me(res.body.token)).status).toBe(200);
});
