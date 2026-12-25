// Payouts, two-step sign-in, error reports, backup downloads and part editing.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/mechaspare-test';
process.env.PORT = '0';
process.env.BACKUP_DIR = process.env.BACKUP_DIR || require('path').join(require('os').tmpdir(), 'mechaspare-test-backups');

const request = require('supertest');
const mongoose = require('mongoose');
const speakeasy = require('speakeasy');
const { app } = require('../server');
const { balanceFor } = require('../utils/payouts');
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const Payment = require('../models/Payment');
const Payout = require('../models/Payout');
const ErrorLog = require('../models/ErrorLog');
const ServiceRequest = require('../models/ServiceRequest');
const SparePart = require('../models/SparePart');

const PASSWORD = 'password123';
const models = [User, Mechanic, Payment, Payout, ErrorLog, ServiceRequest, SparePart];
const as = (token) => ({ Authorization: `Bearer ${token}` });
const login = (email, extra = {}) => request(app).post('/api/auth/login').send({ email, password: PASSWORD, ...extra });

describe('Safety and money', () => {
  let admin; let mechanicToken; let customerToken; let customer; let mechanic;

  const job = async ({ amount, provider, refundAmount, feePercent, status = 'completed' }) => {
    const service = await ServiceRequest.create({
      customer: customer._id, mechanic: mechanic._id, status, serviceType: 'repair', issue: 'Flat tyre',
      vehicle: { make: 'Suzuki', model: 'Mehran', year: 2015 }, location: { coordinates: [33.7, 73] },
      pricing: { customerOffer: amount, finalPrice: amount },
      payment: { status: 'paid', method: provider ? 'online' : 'cash', amount, refundAmount }
    });
    if (provider) await Payment.create({ user: customer._id, kind: 'service', ref: service._id, provider, amount, feePercent, reference: `T${service._id}`, status: 'paid' });
  };

  beforeAll(async () => {
    if (mongoose.connection.readyState !== 1) await new Promise((r, j) => { mongoose.connection.once('connected', r); mongoose.connection.once('error', j); });
    if (!/test/i.test(mongoose.connection.name)) throw new Error('Refusing to run against a real database');
    await Promise.all(models.map((m) => m.deleteMany({})));
    await Payout.init();
    const make = (name, role, n) => User.create({ name, email: `${role}@safety.test`, password: PASSWORD, phone: `+92300765432${n}`, role });
    await make('Admin Person', 'admin', 1);
    customer = await make('Customer Person', 'customer', 2);
    const user = await make('Mechanic Person', 'mechanic', 3);
    mechanic = await Mechanic.create({ user: user._id, licenseNumber: 'LIC1', specialties: ['Engine'], experience: 5, hourlyRate: 1000, minPrice: 500 });
    admin = (await login('admin@safety.test')).body.token;
    customerToken = (await login('customer@safety.test')).body.token;
    mechanicToken = (await login('mechanic@safety.test')).body.token;
  });

  afterAll(async () => {
    if (/test/i.test(mongoose.connection.name)) await Promise.all(models.map((m) => m.deleteMany({})));
    await mongoose.connection.close();
  });

  describe('payouts', () => {
    test('only online payments count, less refunds and the fee at the time', async () => {
      await job({ amount: 5000 }); // cash went straight to the mechanic
      await job({ amount: 2000, provider: 'sandbox', feePercent: 10 });
      await job({ amount: 1000, provider: 'sandbox', feePercent: 0, refundAmount: 400 });
      expect(await balanceFor(mechanic._id)).toMatchObject({ received: 2600, fee: 200, paidOut: 0, requested: 0, available: 2400 });
    });

    test('needs a bank account, and only one request can be open', async () => {
      const ask = () => request(app).post('/api/payouts').set(as(mechanicToken));
      expect((await ask()).status).toBe(400);
      await Mechanic.updateOne({ _id: mechanic._id }, { $set: { bankDetails: { bankName: 'HBL', accountTitle: 'M Person', accountNumber: '12345678' } } });
      const both = await Promise.all([ask(), ask()]);
      expect(both.map((r) => r.status).sort()).toEqual([201, 400]);
      expect(await Payout.countDocuments()).toBe(1);
    });

    test('an admin records the transfer once, and customers or mechanics cannot', async () => {
      const { _id } = await Payout.findOne();
      const pay = (token) => request(app).put(`/api/payouts/${_id}/paid`).set(as(token)).send({ reference: 'TID 99887' });
      expect((await pay(mechanicToken)).status).toBe(403);
      expect((await request(app).get('/api/payouts').set(as(customerToken))).status).toBe(403);
      expect((await request(app).get('/api/payouts').set(as(admin))).body.waiting).toBe(1);
      expect((await pay(admin)).status).toBe(200);
      expect((await pay(admin)).status).toBe(404);
      const mine = await request(app).get('/api/payouts/mine').set(as(mechanicToken));
      expect(mine.body.balance).toMatchObject({ paidOut: 2400, available: 0 });
      expect(mine.body.payouts[0]).toMatchObject({ status: 'paid', reference: 'TID 99887' });
    });

    test('a refund after the request stops the payment; turning it down frees the money', async () => {
      await job({ amount: 3000, provider: 'sandbox', feePercent: 0 });
      const { body } = await request(app).post('/api/payouts').set(as(mechanicToken));
      expect(body.payout.amount).toBe(3000);
      await ServiceRequest.updateOne({ 'pricing.finalPrice': 3000 }, { $set: { 'payment.refundAmount': 1000 } });
      const url = `/api/payouts/${body.payout._id}`;
      expect((await request(app).put(`${url}/paid`).set(as(admin)).send({ reference: 'TID 1' })).status).toBe(400);
      expect((await request(app).put(`${url}/reject`).set(as(admin)).send({ note: 'A customer was refunded' })).status).toBe(200);
      expect((await balanceFor(mechanic._id)).available).toBe(2000);
    });
  });

  describe('two-step sign-in', () => {
    let secret; let codes;
    const now = () => speakeasy.totp({ secret, encoding: 'base32' });

    test('needs the password and a right code to turn on', async () => {
      const post = (path, body, token = admin) => request(app).post(`/api/auth/two-factor/${path}`).set(as(token)).send(body);
      expect((await post('setup', { password: PASSWORD }, customerToken)).status).toBe(403);
      expect((await post('setup', { password: 'wrong' })).status).toBe(400);
      const setup = await post('setup', { password: PASSWORD });
      expect(setup.body.qr).toMatch(/^data:image\/png/);
      ({ secret } = setup.body);
      expect((await login('admin@safety.test')).status).toBe(200); // not on until confirmed
      expect((await post('enable', { code: '000000' })).status).toBe(400);
      const on = await post('enable', { code: now() });
      codes = on.body.backupCodes;
      expect(codes).toHaveLength(8);
    });

    test('sign-in asks for a code, each works once, and secrets never leave the server', async () => {
      const ask = await login('admin@safety.test');
      expect(ask.status).toBe(401);
      expect(ask.body).toMatchObject({ twoFactorRequired: true });
      expect(ask.body.token).toBeUndefined();
      expect((await login('admin@safety.test', { code: now() })).status).toBe(401); // used to turn it on
      const ok = await login('admin@safety.test', { code: codes[0].toLowerCase() });
      expect(ok.status).toBe(200);
      expect(JSON.stringify(ok.body)).not.toMatch(/twoFactor(Secret|BackupCodes)/);
      expect((await login('admin@safety.test', { code: codes[0] })).status).toBe(401);
      expect((await login('admin@safety.test', { password: 'wrong', code: codes[1] })).body.twoFactorRequired).toBeUndefined();
    });

    test('wrong codes lock it, even for a right code', async () => {
      for (let i = 0; i < 6; i += 1) await login('admin@safety.test', { code: '000000' });
      expect((await login('admin@safety.test', { code: codes[2] })).status).toBe(401);
      await User.updateOne({ email: 'admin@safety.test' }, { $unset: { twoFactorLockedUntil: 1 } });
      expect((await request(app).post('/api/auth/two-factor/disable').set(as(admin)).send({ password: PASSWORD, code: codes[2] })).status).toBe(200);
      expect((await login('admin@safety.test')).status).toBe(200);
    }, 20_000); // nine password checks, slow on purpose
  });

  test('error reports are grouped, cleaned of private details, and admin-only', async () => {
    const send = () => request(app).post('/api/errors').send({ message: 'Boom for someone@example.com', where: '/cart', stack: 'at x' });
    expect((await send()).status).toBe(202);
    expect((await send()).status).toBe(202);
    expect((await request(app).get('/api/errors').set(as(customerToken))).status).toBe(403);
    const { body } = await request(app).get('/api/errors').set(as(admin));
    expect(body.open).toBe(1);
    expect(body.errors[0].count).toBe(2);
    expect(JSON.stringify(body)).not.toContain('someone@example.com');
    await request(app).put(`/api/errors/${body.errors[0]._id}/resolve`).set(as(admin)).expect(200);
    expect((await request(app).get('/api/errors').set(as(admin))).body.open).toBe(0);
  });

  test('a backup download needs the password and is a readable archive', async () => {
    const get = (token, password) => request(app).post('/api/admin/backups/download').set(as(token)).send({ password }).buffer(true).parse((res, cb) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); });
    expect((await get(customerToken, PASSWORD)).status).toBe(403);
    expect((await get(admin, 'wrong')).status).toBe(400);
    const res = await get(admin, PASSWORD);
    expect(res.status).toBe(200);
    // Read it back the way any tar program does.
    const files = [];
    for (let at = 0; res.body[at]; ) {
      const h = res.body.subarray(at, at + 512);
      const text = (a, b) => h.toString('latin1', a, b).split('\0')[0].trim();
      expect(h.reduce((t, v, i) => t + (i >= 148 && i < 156 ? 32 : v), 0)).toBe(parseInt(text(148, 156), 8));
      const size = parseInt(text(124, 136), 8);
      files.push(text(0, 100));
      at += 512 + Math.ceil(size / 512) * 512;
    }
    expect(files.some((f) => /users/.test(f))).toBe(true);
    expect((await request(app).get('/api/admin/backups').set(as(admin))).body.lastDownloadAt).toBeTruthy();
  });

  test('changing only the price leaves the stock alone', async () => {
    const part = await SparePart.create({ name: 'Horn', partNumber: 'H-1', category: 'Electrical', brand: 'Hella', company: 'Toyota', description: 'A loud car horn', price: 100, stock: 7 });
    const patch = (body, token = admin) => request(app).patch(`/api/admin/spare-parts/${part._id}`).set(as(token)).send(body);
    expect((await patch({ price: 1 }, customerToken)).status).toBe(403);
    expect((await patch({ stock: -1 })).status).toBe(400);
    expect((await patch({ price: 150 })).body.sparePart).toMatchObject({ price: 150, stock: 7 });
    expect((await patch({ isActive: false })).body.sparePart).toMatchObject({ isActive: false, stock: 7 });
  });
});
