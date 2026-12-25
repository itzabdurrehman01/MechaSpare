// Sending parts back: who can ask, for how long, and how the money comes back.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/mechaspare-test';
process.env.PORT = '0';

const request = require('supertest');
const mongoose = require('mongoose');
const { app } = require('../server');
const User = require('../models/User');
const Order = require('../models/Order');
const Payment = require('../models/Payment');
const Settings = require('../models/Settings');
const SparePart = require('../models/SparePart');
const PartReturn = require('../models/PartReturn');
const ServiceRequest = require('../models/ServiceRequest');
const { refund } = require('../utils/refunds');

const models = [User, Order, Payment, Settings, SparePart, PartReturn, ServiceRequest];
const as = (token) => ({ Authorization: `Bearer ${token}` });
const DAY = 24 * 3600_000;
const PHOTO = '/uploads/requests/00000000-0000-0000-0000-000000000000.jpg';

describe('Part returns', () => {
  let admin; let customer; let other; let me; let pads; let filter;
  const order = (extra = {}) => Order.create({
    user: me, items: [{ part: pads._id, name: 'Brake pads', price: 1000, quantity: 2 }, { part: filter._id, name: 'Oil filter', price: 500, quantity: 1 }],
    subtotal: 2500, shippingFee: 300, total: 2800, paymentStatus: 'paid', orderStatus: 'delivered', deliveredAt: new Date(),
    shippingAddress: { fullName: 'C', phone: '03001234567', addressLine1: 'House 1', city: 'Lahore', province: 'Punjab' }, ...extra
  });
  const ask = (o, body = {}, token = customer) => request(app).post('/api/returns').set(as(token))
    .send({ order: o._id, items: [{ part: pads._id, quantity: 1 }], reason: 'doesnt_fit', notInstalled: true, ...body });
  const decide = (id, accept, message = 'Send it to our shop in Lahore') => request(app).put(`/api/returns/${id}/decide`).set(as(admin)).send({ accept, message });
  const pay = (id, body = {}, token = admin) => request(app).put(`/api/returns/${id}/refund`).set(as(token)).send({ amount: 1000, method: 'credit', restock: true, ...body });
  const credit = async () => (await User.findById(me)).credit || 0;

  beforeAll(async () => {
    if (mongoose.connection.readyState !== 1) await new Promise((r, j) => { mongoose.connection.once('connected', r); mongoose.connection.once('error', j); });
    if (!/test/i.test(mongoose.connection.name)) throw new Error('Refusing to run against a real database');
    await Promise.all(models.map((m) => m.deleteMany({})));
    await PartReturn.createIndexes();
    Settings.clearCache();
    const make = async (role, n) => {
      const u = await User.create({ name: `${role} person`, email: `${n}@returns.test`, password: 'password123', phone: `+92300765443${n}`, role });
      return { id: u._id, token: (await request(app).post('/api/auth/login').send({ email: `${n}@returns.test`, password: 'password123' })).body.token };
    };
    admin = (await make('admin', 1)).token;
    const c = await make('customer', 2);
    customer = c.token; me = c.id;
    other = (await make('customer', 3)).token;
    const part = (name, n) => SparePart.create({ name, partNumber: `RT-${n}`, category: 'Brakes', brand: 'Bosch', price: 1000, stock: 10, description: 'A part', company: 'Bosch', compatibility: [{ make: 'Toyota', model: 'Corolla', year: 2015 }] });
    pads = await part('Brake pads', 1);
    filter = await part('Oil filter', 2);
  });
  beforeEach(async () => { await Promise.all([PartReturn, Order, Payment].map((m) => m.deleteMany({}))); await User.updateMany({}, { credit: 0 }); });
  afterAll(async () => {
    if (/test/i.test(mongoose.connection.name)) await Promise.all(models.map((m) => m.deleteMany({})));
    Settings.clearCache();
    await mongoose.connection.close();
  });

  test('ask, accept, refund: the money and the stock come back once', async () => {
    const o = await order();
    const r = await ask(o);
    expect(r.status).toBe(201);
    const { _id, suggestedRefund } = r.body.return;
    expect(suggestedRefund).toBe(1000);
    expect((await ask(o)).body.message).toMatch(/already asked/);
    expect((await pay(_id)).status).toBe(400); // not accepted yet
    expect((await decide(_id, true)).body.return.status).toBe('approved');
    expect((await decide(_id, false)).status).toBe(400);
    const both = await Promise.all([pay(_id), pay(_id)]);
    expect(both.map((x) => x.status).sort()).toEqual([200, 400]);
    expect(await credit()).toBe(1000);
    expect((await SparePart.findById(pads._id)).stock).toBe(11);
    const saved = await Order.findById(o._id);
    expect([saved.refundedAmount, saved.paymentStatus]).toEqual([1000, 'paid']);
    const [mine] = (await request(app).get('/api/orders').set(as(customer))).body.orders;
    expect(mine.returnable).toEqual({ [pads._id]: 1, [filter._id]: 1 });
    expect(mine.returns[0].refund.note).toBeUndefined();
    expect((await ask(o, { items: [{ part: pads._id, quantity: 2 }] })).body.message).toMatch(/more than you bought/);
  });

  test('only delivered and paid orders, within the time, by their owner, and not installed', async () => {
    expect((await ask(await order({ orderStatus: 'shipped' }))).status).toBe(400);
    expect((await ask(await order({ deliveredAt: new Date(Date.now() - 8 * DAY) }))).body.message).toMatch(/time to return/);
    const o = await order();
    expect((await ask(o, {}, other)).status).toBe(404);
    expect((await ask(o, { notInstalled: false })).body.message).toMatch(/installed/);
    expect((await ask(o, { items: [{ part: new mongoose.Types.ObjectId(), quantity: 1 }] })).status).toBe(400);
    expect((await ask(o, { reason: 'damaged' })).body.message).toMatch(/photo/);
    expect((await ask(o, { images: ['https://evil.example/x.jpg'] })).status).toBe(400);
    await ServiceRequest.collection.insertOne({ fitOrder: o._id, status: 'completed' });
    expect((await ask(o)).body.message).toMatch(/installed/);
    expect((await ask(o, { reason: 'wrong_part' })).status).toBe(201);
  });

  test('0 days turns returns off', async () => {
    expect((await request(app).put('/api/admin/settings').set(as(admin)).send({ returnDays: 0 })).status).toBe(200);
    const o = await order();
    expect((await ask(o)).status).toBe(400);
    await request(app).put('/api/admin/settings').set(as(admin)).send({ returnDays: 7 });
    expect((await request(app).get('/api/settings/public')).body.returnDays).toBe(7);
  });

  test('the suggested refund counts the promo, and delivery when we got the whole order wrong', async () => {
    const o = await order({ promoDiscount: 250, discount: 250, total: 2550 });
    const all = [{ part: pads._id, quantity: 2 }, { part: filter._id, quantity: 1 }];
    const part = await ask(o);
    expect(part.body.return.suggestedRefund).toBe(900);
    expect((await request(app).put(`/api/returns/${part.body.return._id}/cancel`).set(as(other))).status).toBe(400);
    expect((await request(app).put(`/api/returns/${part.body.return._id}/cancel`).set(as(customer))).status).toBe(200);
    expect((await ask(o, { items: all, reason: 'wrong_part' })).body.return.suggestedRefund).toBe(2550);
  });

  test('refused returns can be asked again; only admins decide and see them', async () => {
    const o = await order();
    const { _id } = (await ask(o)).body.return;
    expect((await request(app).get('/api/returns').set(as(customer))).status).toBe(403);
    expect((await pay(_id, {}, customer)).status).toBe(403);
    expect((await request(app).get('/api/returns?status=open').set(as(admin))).body.returns).toHaveLength(1);
    expect((await decide(_id, false, 'no')).status).toBe(400);
    expect((await decide(_id, false, 'The box was opened')).body.return.note).toBe('The box was opened');
    expect((await ask(o)).status).toBe(201);
  });

  test('never more than was paid, online or as credit, and a failed refund stays open', async () => {
    const o = await order({ total: 2300, creditUsed: 500, discount: 500, paymentMethod: 'sandbox' });
    await Payment.create({ user: me, kind: 'order', ref: o._id, provider: 'sandbox', amount: 2300, reference: 'RT-PAY', status: 'paid' });
    const { _id } = (await ask(o, { items: [{ part: pads._id, quantity: 2 }], reason: 'wrong_part' })).body.return;
    await decide(_id, true);
    expect((await pay(_id, { method: 'original', amount: 2301 })).status).toBe(400);
    expect((await PartReturn.findById(_id)).status).toBe('approved');
    expect((await pay(_id, { method: 'original', amount: 2000, restock: false })).status).toBe(200);
    expect((await Payment.findOne({ ref: o._id })).status).toBe('paid');
    const more = (amount, method) => refund({ kind: 'order', ref: o._id, amount, method, reason: 'x' });
    expect((await more(400, 'original')).error).toBeTruthy();
    const two = await Promise.all([more(800, 'credit'), more(800, 'credit')]);
    expect(two.filter((x) => !x.error)).toHaveLength(1);
    const end = await Order.findById(o._id);
    expect([end.refundedAmount, end.paymentStatus]).toEqual([2800, 'refunded']);
    expect(await credit()).toBe(800);
  });

  test('cash can only come back as credit, and nothing is lost when that’s refused', async () => {
    const o = await order();
    const { _id } = (await ask(o)).body.return;
    await decide(_id, true);
    expect((await pay(_id, { method: 'original' })).body.message).toMatch(/credit instead/);
    expect((await Order.findById(o._id)).refundedAmount).toBe(0);
    expect((await pay(_id)).status).toBe(200);
  });
});
