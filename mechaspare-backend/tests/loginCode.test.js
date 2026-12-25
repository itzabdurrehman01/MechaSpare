// Logging in with an emailed one-time code instead of the password.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/mechaspare-test';
process.env.PORT = '0';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';
const request = require('supertest');
const mongoose = require('mongoose');
const { app } = require('../server');
const User = require('../models/User');
const mailer = require('../services/mailer');
const twoFactor = require('../services/twoFactorAuthService');

let email; // a new account for every test
let mails;
const post = (path, data) => request(app).post('/api/auth/' + path).send(data);
const enter = (emailCode, more) => post('login-code/verify', { email, emailCode, ...more });
const lastCode = () => mails.mock.calls.at(-1)?.[0].html.match(/>(\d{6})</)?.[1];
const ask = async (to = email) => {
  const res = await post('login-code', { email: to });
  return { res, code: lastCode() };
};
const other = (code) => (code === '000000' ? '000001' : '000000');
const minutesPass = async (n) => {
  const user = await User.findOne({ email }).select('+loginCodeExpire +loginCodeTriesReset');
  await User.updateOne({ email }, {
    $set: {
      loginCodeExpire: new Date(user.loginCodeExpire - n * 60000),
      loginCodeTriesReset: new Date(user.loginCodeTriesReset - n * 60000)
    }
  });
};

beforeAll(async () => { if (mongoose.connection.readyState !== 1) await mongoose.connect(process.env.MONGODB_URI); });
beforeEach(async () => {
  mails = jest.spyOn(mailer, 'sendQuietly').mockResolvedValue(true);
  email = 'otp-' + new mongoose.Types.ObjectId() + '@otp.test';
  await User.create({ name: 'One Time', email, password: 'my-password', phone: '03001234567' });
});
afterEach(() => jest.restoreAllMocks());
afterAll(() => mongoose.disconnect());

test('the code signs in once, and confirms the email', async () => {
  const { code } = await ask(' ' + email.toUpperCase() + ' ');
  expect((await User.findOne({ email }).select('+loginCode')).loginCode).not.toContain(code);
  const both = await Promise.all([enter(code), enter(code)]);
  expect(both.map((r) => r.status).sort()).toEqual([200, 400]);
  const { body } = both.find((r) => r.status === 200);
  expect(body.user).toMatchObject({ email, role: 'customer', isVerified: true });
  expect(JSON.stringify(body)).not.toMatch(/loginCode/);
  const me = await request(app).get('/api/auth/me').set({ Authorization: 'Bearer ' + body.token });
  expect(me.body.user.isVerified).toBe(true);
  expect((await enter(code)).status).toBe(400);
  expect((await post('login', { email, password: 'my-password' })).status).toBe(200); // the password still works
});

test('a code stops after 10 minutes', async () => {
  const { code } = await ask();
  await minutesPass(11);
  expect((await enter(code)).status).toBe(400);
  expect((await enter((await ask()).code)).status).toBe(200);
});

test('five wrong tries an hour, however many codes are asked for', async () => {
  const { code } = await ask();
  await Promise.all([1, 2, 3, 4, 5].map(() => enter(other(code))));
  expect((await enter(code)).status).toBe(400);
  await minutesPass(15);
  await ask();
  expect(mails).toHaveBeenCalledTimes(1); // no email with a code that couldn't be used
  await minutesPass(50);
  expect((await enter((await ask()).code)).status).toBe(200);
});

test('no hint about which emails have accounts, and one email per press', async () => {
  const { res, code } = await ask();
  await ask();
  expect((await post('login-code', { email: 'nobody-' + email })).body).toEqual(res.body);
  expect(mails).toHaveBeenCalledTimes(1);
  await User.updateOne({ email }, { $set: { isActive: false } });
  expect((await enter(code)).status).toBe(400); // a closed account stays closed
  expect((await post('login-code/verify', { email: { $ne: '' }, emailCode: '123456' })).status).toBe(400);
  expect((await enter({ $ne: '' })).status).toBe(400);
});

test('a reset code can’t log in, and two-step sign-in is still asked for', async () => {
  await post('forgot-password', { email });
  const resetCode = lastCode();
  const { code } = await ask();
  if (resetCode !== code) expect((await enter(resetCode)).status).toBe(400);
  await User.updateOne({ email }, { $set: { twoFactorEnabled: true } });
  const verify = jest.spyOn(twoFactor, 'verify').mockImplementation(async (id, c) => ({ ok: c === '654321' }));
  const first = await enter(code);
  expect(first.status).toBe(401);
  expect(first.body).toMatchObject({ twoFactorRequired: true });
  expect(first.body.token).toBeUndefined();
  expect((await enter(code, { code: '111111' })).status).toBe(401);
  expect((await enter(code, { code: '654321' })).status).toBe(200);
  expect(verify).toHaveBeenCalledTimes(2);
});
