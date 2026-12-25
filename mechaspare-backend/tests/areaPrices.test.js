// Area prices on the server: learning from jobs, offers and typed-in prices,
// and refusing offers outside the range.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/mechaspare-test';
process.env.PORT = '0';

const request = require('supertest');
const mongoose = require('mongoose');
const { app } = require('../server');
const areaPrices = require('../services/areaPrices');
const online = require('../utils/onlinePrices');

const models = ['User', 'Mechanic', 'ServiceRequest', 'Settings', 'PriceModel', 'KnownPrice'].map((n) => require(`../models/${n}`));
const [User, Mechanic, ServiceRequest, Settings, PriceModel, KnownPrice] = models;
const HERE = [33.72, 73.04];
const LAHORE = online.CITIES.Lahore.slice(0, 2);
const PASSWORD = 'password123';

describe('Area prices', () => {
  const t = {}; const ids = {}; let mechanic;
  const call = (method, url, who, body) => {
    const r = request(app)[method](`/api${url}`);
    if (who) r.set({ Authorization: `Bearer ${t[who]}` });
    return body ? r.send(body) : r;
  };
  const range = async (job, at = HERE, more = '') => (await call('get', `/area-prices/estimate?job=${job}&lat=${at[0]}&lng=${at[1]}${more}`)).body.range;
  const ask = (offer, extra = {}) => call('post', '/services/request', 'customer', {
    serviceType: 'emergency', problem: 'battery', vehicle: { make: 'Suzuki', model: 'Mehran', year: 2015 }, issue: 'Battery / jump start - needs help',
    location: { coordinates: HERE, address: 'F-7, Islamabad' }, pricing: { customerOffer: offer }, ...extra
  });
  // Finished jobs by different people, unless `same` is set.
  const finished = (n, price, { at = HERE, same = false, ...extra } = {}) => ServiceRequest.insertMany(Array.from({ length: n }, () => ({
    customer: same ? ids.customer : new mongoose.Types.ObjectId(), mechanic: same ? mechanic._id : new mongoose.Types.ObjectId(), status: 'completed', serviceType: 'emergency', problem: 'battery',
    vehicle: { make: 'Suzuki', model: 'Mehran', year: 2015 }, issue: 'Battery / jump start - needs help', location: { type: 'Point', coordinates: at }, scheduleDate: new Date('2026-12-20T09:00:00Z'),
    pricing: { customerOffer: price, finalPrice: price }, ...extra
  })));

  beforeAll(async () => {
    if (mongoose.connection.readyState !== 1) await new Promise((r, j) => { mongoose.connection.once('connected', r); mongoose.connection.once('error', j); });
    if (!/test/i.test(mongoose.connection.name)) throw new Error('Refusing to run against a real database');
    await Promise.all(models.map((m) => m.deleteMany({})));
    await Promise.all(models.map((m) => m.init()));
    await Settings.create({ key: 'platform', priceJumpStart: 2000, priceTyreChange: 1500, minCustomerOffer: 500 });
    Settings.clearCache();
    const make = async (name, role, n) => {
      const user = await User.create({ name, email: `${n}@prices.test`, password: PASSWORD, phone: `+92300765466${n}`, role, phoneVerified: true, location: { type: 'Point', coordinates: HERE } });
      ids[role] = user._id;
      if (role === 'mechanic') mechanic = await Mechanic.create({ user: user._id, licenseNumber: 'AP-1', specialties: ['Engine'], experience: 5, hourlyRate: 500, minPrice: 500, verificationStatus: 'approved', isVerified: true });
      return (await request(app).post('/api/auth/login').send({ email: `${n}@prices.test`, password: PASSWORD })).body.token;
    };
    t.admin = await make('Admin Person', 'admin', 1);
    t.customer = await make('Customer Person', 'customer', 2);
    t.mechanic = await make('Zain Ahmed', 'mechanic', 3);
  });
  beforeEach(async () => { await Promise.all([ServiceRequest, KnownPrice, PriceModel].map((m) => m.deleteMany({}))); areaPrices.clearCache(); });
  afterAll(async () => {
    if (/test/i.test(mongoose.connection.name)) await Promise.all(models.map((m) => m.deleteMany({})));
    Settings.clearCache();
    await mongoose.connection.close();
  });

  test('starts from online prices: dearer in Islamabad than in Bahawalpur', async () => {
    const [big, small] = [await range('electrical'), await range('electrical', online.CITIES.Bahawalpur)];
    expect(big.min).toBeLessThan(big.fair);
    expect(big.max).toBeGreaterThan(big.fair);
    expect(small.fair).toBeLessThan(big.fair * 0.9);
    expect(big.seen).toBe(0);
    expect((await PriceModel.findById('current')).learnedFrom.online).toBeGreaterThan(90);
    expect(online.cityLevel([26.0, 63.0])).toBeCloseTo(1, 1);
  });

  test('finished jobs move the price in their own area, much less elsewhere', async () => {
    const [before, away] = [await range('battery'), await range('battery', LAHORE)];
    await finished(25, 3600);
    await areaPrices.train();
    const [after, lahore] = [await range('battery'), await range('battery', LAHORE)];
    expect(after.fair).toBeGreaterThan(3100);
    expect(after.seen).toBe(25);
    expect(after.max / after.min).toBeLessThan(before.max / before.min);
    expect(lahore.fair - away.fair).toBeLessThan((after.fair - before.fair) / 2);
  });

  test('two people can’t set an area’s price alone, and refunds and set-price jobs teach nothing', async () => {
    await finished(40, 6000, { same: true });
    await finished(10, 6000, { payment: { status: 'refunded' } });
    await finished(10, 6000, { fixedJob: 'jump_start' });
    const alone = (await areaPrices.train(), await range('battery')).fair;
    await ServiceRequest.deleteMany({});
    await finished(40, 6000);
    const many = (await areaPrices.train(), await range('battery')).fair;
    expect(alone).toBeLessThan(many * 0.85);
    await ServiceRequest.deleteMany({});
    await finished(20, 6000, { payment: { status: 'refunded' } });
    expect((await areaPrices.train()).learnedFrom.jobs).toBe(0);
  });

  test('offers outside the range are refused, for customers and mechanics', async () => {
    const r = await range('battery');
    const low = await ask(r.min - 50);
    expect([low.status, low.body.message]).toEqual([400, `The lowest price for this job here is PKR ${r.min.toLocaleString('en-US')}`]);
    expect((await ask(r.max + 50)).status).toBe(400);
    const { serviceRequest: job } = (await ask(r.fair)).body;
    expect(job.pricing.range).toMatchObject({ min: r.min, max: r.max });
    expect((await call('put', `/services/${job._id}/offer`, 'customer', { amount: r.max + 100 })).status).toBe(400);
    expect((await call('put', `/services/${job._id}/offer`, 'customer', { amount: r.max })).status).toBe(200);
    const [seen] = (await call('get', '/mechanics/available-jobs', 'mechanic')).body.jobs;
    expect(seen.range.max).toBe(r.max);
    expect((await call('post', `/mechanics/jobs/${job._id}/bid`, 'mechanic', { amount: r.max + 100 })).status).toBe(400);
    expect((await call('post', `/mechanics/jobs/${job._id}/bid`, 'mechanic', { amount: r.min })).body.message).toMatch(/can’t be lower/); // than what the customer already offers
    expect((await call('post', `/mechanics/jobs/${job._id}/bid`, 'mechanic', { amount: r.max })).status).toBe(200);
  });

  test('older apps, which don’t say which problem, get the same limits; "something else" has none', async () => {
    const r = await range('battery');
    expect((await ask(r.max + 500, { problem: undefined })).status).toBe(400);
    const other = await ask(30000, { problem: 'other', issue: 'Something else - needs help', serviceType: 'repair' });
    expect(other.status).toBe(201);
    expect(other.body.serviceRequest.pricing.range?.max).toBeUndefined();
  });

  test('the admin can stop the limits; the range is then only advice', async () => {
    const r = await range('battery');
    expect((await call('put', '/admin/settings', 'admin', { limitPrices: false })).body.settings.limitPrices).toBe(false);
    expect((await ask(r.max + 5000)).status).toBe(201);
    await call('put', '/admin/settings', 'admin', { limitPrices: true });
  });

  test('a price the admin types in is learned straight away, and can be removed', async () => {
    const before = (await range('fuel')).fair;
    expect((await call('post', '/area-prices/known', 'customer', {})).status).toBe(403);
    expect((await call('post', '/area-prices/known', 'admin', { job: 'tow', price: 5000, coordinates: HERE, place: 'F-7' })).status).toBe(400);
    let res;
    for (const price of [3400, 3500, 3600]) res = await call('post', '/area-prices/known', 'admin', { job: 'fuel', price, coordinates: HERE, place: 'F-7, Islamabad' });
    expect([res.status, res.body.learnedFrom.known]).toEqual([201, 3]);
    expect((await range('fuel')).fair).toBeGreaterThan(before + 500);
    for (const k of res.body.known) await call('delete', `/area-prices/known/${k._id}`, 'admin');
    expect((await range('fuel')).fair).toBe(before);
  });

  test('tows follow the distance; only a believable distance is taken from the app', async () => {
    const to = (km) => `&toLat=${HERE[0] - km / 111}&toLng=${HERE[1]}`;
    const [near, far] = [await range('tow', HERE, to(5)), await range('tow', HERE, to(30))];
    expect(far.fair).toBeGreaterThan(near.fair + 1000);
    expect(await range('tow')).toBeNull();
    expect(areaPrices.towKm(HERE, [HERE[0] - 0.09, HERE[1]], 14)).toBe(14);
    expect(areaPrices.towKm(HERE, [HERE[0] - 0.09, HERE[1]], 900)).toBeLessThan(20);
    expect((await call('get', '/area-prices/estimate?job=battery&lat=99&lng=1')).status).toBe(400);
  });

  test('the admin page gets every job’s prices for a place', async () => {
    expect((await call('get', '/area-prices', 'customer')).status).toBe(403);
    const page = (await call('get', '/area-prices', 'admin')).body;
    expect(page.cities.length).toBeGreaterThan(30);
    expect(page.sources.list.length).toBeGreaterThan(5);
    const { rows } = (await call('get', `/area-prices/table?lat=${HERE[0]}&lng=${HERE[1]}`, 'admin')).body;
    expect(rows).toHaveLength(9);
    rows.forEach((r) => expect(r.min <= r.fair && r.fair <= r.max).toBe(true));
  });
});
