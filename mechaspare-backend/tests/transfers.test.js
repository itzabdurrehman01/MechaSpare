// Paying by transfer, contact details, waiting emails and backup reminders.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/mechaspare-test';
process.env.PORT = '0';

const request = require('supertest');
const mongoose = require('mongoose');
const { app } = require('../server');
const mailer = require('../services/mailer');
const { cancelStaleOnlineOrders } = require('../utils/staleOrders');
const { remindAboutBackup } = require('../utils/backupReminder');
const { readBuild } = require('../utils/appRelease');
const User = require('../models/User');
const Order = require('../models/Order');
const Settings = require('../models/Settings');
const SparePart = require('../models/SparePart');
const ErrorLog = require('../models/ErrorLog');
const EmailOutbox = require('../models/EmailOutbox');

const PASSWORD = 'password123';
const models = [User, Order, Settings, SparePart, ErrorLog, EmailOutbox];
const as = (token) => ({ Authorization: `Bearer ${token}` });
const DAY = 24 * 3600_000;

describe('Transfers, contact details and emails', () => {
  let admin; let customer; let other; let part;
  const realFetch = global.fetch;
  const shippingAddress = { fullName: 'Customer Person', phone: '03001234567', addressLine1: 'House 1', city: 'Lahore', province: 'Punjab' };
  const buy = () => request(app).post('/api/orders').set(as(customer)).send({ items: [{ part: part._id, quantity: 1 }], shippingAddress, paymentMethod: 'transfer' });
  const check = (id, received) => request(app).put(`/api/admin/orders/${id}/transfer`).set(as(admin)).send({ received });
  const send = (id, token = customer) => request(app).post(`/api/orders/${id}/transfer`).set(as(token)).send({ reference: 'TX-123456' });

  beforeAll(async () => {
    if (mongoose.connection.readyState !== 1) await new Promise((r, j) => { mongoose.connection.once('connected', r); mongoose.connection.once('error', j); });
    if (!/test/i.test(mongoose.connection.name)) throw new Error('Refusing to run against a real database');
    await Promise.all(models.map((m) => m.deleteMany({})));
    Settings.clearCache();
    const make = async (name, role, n) => {
      await User.create({ name, email: `${n}@transfer.test`, password: PASSWORD, phone: `+92300765433${n}`, role });
      return (await request(app).post('/api/auth/login').send({ email: `${n}@transfer.test`, password: PASSWORD })).body.token;
    };
    admin = await make('Admin Person', 'admin', 1);
    customer = await make('Customer Person', 'customer', 2);
    other = await make('Other Person', 'customer', 3);
    part = await SparePart.create({ name: 'Brake pads', partNumber: 'TR-1', category: 'Brakes', brand: 'Bosch', price: 1000, stock: 10, description: 'Front pads', company: 'Bosch', compatibility: [{ make: 'Toyota', model: 'Corolla', year: 2015 }] });
  });
  afterEach(() => { global.fetch = realFetch; delete process.env.BREVO_API_KEY; delete process.env.EMAIL_FROM; });
  afterAll(async () => {
    if (/test/i.test(mongoose.connection.name)) await Promise.all(models.map((m) => m.deleteMany({})));
    Settings.clearCache();
    await mongoose.connection.close();
  });

  test('transfers are off until an account is added; only signed-in people see it', async () => {
    expect((await buy()).status).toBe(400);
    expect((await SparePart.findById(part._id)).stock).toBe(10);
    const bad = await request(app).put('/api/admin/settings').set(as(admin)).send({ transferAccounts: [{ method: 'HBL', title: 'Shop', number: '<b>1</b>' }] });
    expect(bad.status).toBe(400);
    const ok = await request(app).put('/api/admin/settings').set(as(admin)).send({ supportPhone: '+92 300 1234567', supportEmail: '', transferAccounts: [{ method: 'HBL', title: 'Test Shop', number: '0000 1111 2222' }] });
    expect(ok.status).toBe(200);
    expect((await request(app).get('/api/orders/transfer-accounts')).status).toBe(401);
    expect((await request(app).get('/api/orders/transfer-accounts').set(as(customer))).body.accounts).toEqual([{ method: 'HBL', title: 'Test Shop', number: '0000 1111 2222' }]);
    const pub = (await request(app).get('/api/settings/public')).body;
    expect(pub.contact).toEqual({ phone: '+92 300 1234567', whatsapp: '', email: '', hours: '' });
    expect(JSON.stringify(pub)).not.toContain('1111');
    expect((await request(app).put('/api/admin/settings').set(as(admin)).send({ supportPhone: 'call me' })).status).toBe(400);
  });

  test('ships only after an admin confirms the money arrived', async () => {
    const { _id } = (await buy()).body.order;
    expect((await check(_id, true)).status).toBe(400); // nothing sent yet
    expect((await send(_id, other)).status).toBe(400); // someone else's order
    expect((await send(_id)).body.order.transfer.reference).toBe('TX-123456');
    const ship = () => request(app).put(`/api/admin/orders/${_id}/status`).set(as(admin)).send({ status: 'shipped' });
    expect((await ship()).status).toBe(400);
    expect((await request(app).put(`/api/admin/orders/${_id}/transfer`).set(as(customer)).send({ received: true })).status).toBe(403);
    const no = await check(_id, false);
    expect(no.body.order.transfer.sentAt).toBeUndefined();
    await send(_id);
    expect((await check(_id, true)).body.order.paymentStatus).toBe('paid');
    expect((await check(_id, true)).status).toBe(400);
    expect((await ship()).status).toBe(200);
  });

  test('an order with no transfer is cancelled after a day; one that was sent waits', async () => {
    const unsent = (await buy()).body.order._id;
    const sent = (await buy()).body.order._id;
    await send(sent);
    await cancelStaleOnlineOrders();
    expect((await Order.findById(unsent)).orderStatus).toBe('pending');
    const { stock } = await SparePart.findById(part._id);
    await Order.updateMany({ _id: { $in: [unsent, sent] } }, { $set: { 'transfer.dueAt': new Date(Date.now() - 1000) } });
    await cancelStaleOnlineOrders();
    expect((await Order.findById(unsent)).orderStatus).toBe('cancelled');
    expect((await Order.findById(sent)).orderStatus).toBe('pending');
    expect((await SparePart.findById(part._id)).stock).toBe(stock + 1);
  });

  test('a blocked email waits, tells the admin which address to approve, and goes out later', async () => {
    process.env.BREVO_API_KEY = 'test'; process.env.EMAIL_FROM = 'shop@transfer.test';
    let answer = { status: 401, text: '{"message":"unrecognised IP address 203.0.113.9. If you performed this"}' };
    const calls = [];
    global.fetch = async (url, opts) => { calls.push(JSON.parse(opts.body)); return { ok: answer.status < 300, status: answer.status, text: async () => answer.text }; };
    expect(await mailer.sendQuietly({ to: 'a@transfer.test', subject: 'One', html: '<p>1</p>' })).toBe(false);
    const list = (await request(app).get('/api/errors').set(as(admin))).body;
    expect(list.emails).toEqual({ waiting: 1, blockedAddress: '203.0.113.9' });
    expect((await request(app).post('/api/errors/emails/retry').set(as(customer))).status).toBe(403);
    expect((await request(app).post('/api/errors/emails/retry').set(as(admin))).body).toEqual({ sent: 0, waiting: 1 });
    answer = { status: 201, text: '' };
    calls.length = 0;
    const both = await Promise.all([mailer.retryWaiting(), mailer.retryWaiting()]); // at the same time: still sent once
    expect(both[0]).toEqual({ sent: 1, waiting: 0 });
    expect(calls).toHaveLength(1);
    answer = { status: 400, text: 'bad address' };
    await mailer.sendQuietly({ to: 'broken', subject: 'Two', html: '' });
    expect(await EmailOutbox.countDocuments()).toBe(0);
  });

  test('admins are reminded about a backup once a week', async () => {
    await Settings.collection.updateOne({ key: 'platform' }, { $set: { createdAt: new Date(Date.now() - 8 * DAY) } });
    expect(await remindAboutBackup()).toBe(1);
    expect(await remindAboutBackup()).toBe(0);
    await Settings.updateOne({ key: 'platform' }, { $set: { backupReminderAt: new Date(Date.now() - 8 * DAY), lastBackupDownloadAt: new Date() } });
    expect(await remindAboutBackup()).toBe(0);
  });

  test('reads the app build from the download label', () => {
    const asset = { name: 'MechaSpare-android.apk', label: 'MechaSpare for Android (build 42)', browser_download_url: 'https://x/y.apk' };
    expect(readBuild({ assets: [asset] })).toEqual({ build: 42, url: 'https://x/y.apk' });
    expect(readBuild({ assets: [{ ...asset, label: '' }] })).toBeNull();
    expect(readBuild({ message: 'Not Found' })).toBeNull();
  });
});
