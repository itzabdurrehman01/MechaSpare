// The customer answers one mechanic's price with their own, and turn-by-turn directions.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/mechaspare-test';
process.env.PORT = '0';

const request = require('supertest');
const mongoose = require('mongoose');
const { app } = require('../server');
const { turnsOf } = require('../utils/geoProviders');

const [User, Mechanic, ServiceRequest] = ['User', 'Mechanic', 'ServiceRequest'].map((n) => require(`../models/${n}`));
const HERE = [33.72, 73.04];

describe('Prices going back and forth', () => {
  const t = {}; const ids = {}; const mech = {};
  let job; let sent; let io;
  const call = (method, url, who, body) => request(app)[method](`/api${url}`).set({ Authorization: `Bearer ${t[who]}` }).send(body);
  const bid = (who, amount) => call('post', `/mechanics/jobs/${job._id}/bid`, who, { amount });
  const offerOf = async (who) => (await call('get', `/services/${job._id}/offers`, 'customer')).body.offers.find((o) => String(o.mechanic._id) === String(mech[who]._id));
  const counter = async (who, amount, as = 'customer') => call('put', `/services/${job._id}/offers/${(await offerOf(who))._id}/counter`, as, { amount });

  beforeAll(async () => {
    if (mongoose.connection.readyState !== 1) await new Promise((r, j) => { mongoose.connection.once('connected', r); mongoose.connection.once('error', j); });
    if (!/test/i.test(mongoose.connection.name)) throw new Error('Refusing to run against a real database');
    await mongoose.connection.dropDatabase();
    const make = async (key, role, n) => {
      const user = await User.create({ name: `${key} Person`, email: `${n}@price.test`, password: 'password123', phone: `+92300765477${n}`, role, phoneVerified: true, location: { type: 'Point', coordinates: HERE } });
      ids[key] = user._id;
      if (role === 'mechanic') mech[key] = await Mechanic.create({ user: user._id, licenseNumber: `PT-${n}`, specialties: ['Engine'], experience: 5, hourlyRate: 500, minPrice: 500, verificationStatus: 'approved', isVerified: true, availability: { isAvailable: true } });
      t[key] = (await request(app).post('/api/auth/login').send({ email: `${n}@price.test`, password: 'password123' })).body.token;
    };
    await make('customer', 'customer', 1); await make('other', 'customer', 2); await make('zain', 'mechanic', 3); await make('bilal', 'mechanic', 4);
    io = app.get('io');
  });
  beforeEach(async () => {
    sent = [];
    const to = (rooms) => ({ to: (r) => to([...rooms, r]), emit: (event, body) => { sent.push({ rooms, event, body }); } });
    app.set('io', { to: (r) => to([r]) });
    job = await ServiceRequest.create({
      customer: ids.customer, status: 'pending', serviceType: 'repair', vehicle: { make: 'Suzuki', model: 'Mehran', year: 2015 }, issue: 'Brakes - needs help',
      location: { type: 'Point', coordinates: HERE, address: 'F-7, Islamabad' }, pricing: { customerOffer: 2000, range: { min: 1500, fair: 2200, max: 4000 } }
    });
  });
  afterEach(async () => { app.set('io', io); await ServiceRequest.updateMany({}, { $set: { status: 'cancelled' } }); });
  afterAll(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });
  const events = (name) => sent.filter((e) => e.event === name);

  test('the mechanic sees the customer’s answer at once, and taking it books them', async () => {
    await bid('zain', 3000); await bid('bilal', 2900);
    expect((await counter('zain', 2500)).status).toBe(200);
    expect(events('customer-counter')).toEqual([{ rooms: [`mechanic-${mech.zain._id}`], event: 'customer-counter', body: { serviceRequestId: job._id, price: 2500, myBid: 3000, secondsLeft: 300 } }]);
    const mine = (await call('get', '/mechanics/available-jobs', 'zain')).body.jobs[0];
    expect(mine).toMatchObject({ myBid: 3000, myCounter: 2500 });
    expect((await call('get', '/mechanics/available-jobs', 'bilal')).body.jobs[0].myCounter).toBeNull(); // only theirs

    const res = await bid('zain', 2500);
    expect(res.body.booked).toBe(true);
    const saved = await ServiceRequest.findById(job._id);
    expect(saved).toMatchObject({ status: 'accepted', pricing: expect.objectContaining({ finalPrice: 2500, mechanicPrice: 2500 }) });
    expect(String(saved.mechanic)).toBe(String(mech.zain._id));
    expect(saved.bids.map((b) => b.status)).toEqual(['accepted', 'rejected']);
    expect(events('offer-accepted')[0].rooms).toEqual([`mechanic-${mech.zain._id}`]);
    expect(events('service-status-updated')[0].rooms).toContain(`user-${ids.customer}`);
    await new Promise((r) => { setTimeout(r, 300); }); // told after the reply
    expect(events('job-removed').some((e) => e.rooms.includes(`mechanic-${mech.bilal._id}`))).toBe(true);
    expect((await bid('bilal', 2900)).status).toBe(404);
  });

  test('another price from the mechanic starts a new round instead of booking', async () => {
    await bid('zain', 3000); await counter('zain', 2200);
    const res = await bid('zain', 2600);
    expect(res.body.booked).toBeUndefined();
    expect(await offerOf('zain')).toMatchObject({ price: 2600, counter: null });
    expect((await bid('zain', 2200)).body.booked).toBeUndefined(); // the old answer no longer counts
    expect((await ServiceRequest.findById(job._id)).status).toBe('pending');
  });

  test('prices that make no sense, and other people, are refused', async () => {
    await bid('zain', 3000);
    expect((await counter('zain', 3000)).body.message).toMatch(/lower than theirs/);
    expect((await counter('zain', 1200)).status).toBe(400); // under this area's range
    expect((await counter('zain', 2500, 'other')).status).toBe(404);
    expect((await counter('zain', 2500, 'zain')).status).toBe(403);
    expect(events('customer-counter')).toHaveLength(0);
  });
});

describe('Directions', () => {
  test('keeps only what the driver has to do, with how far along it comes', () => {
    const step = (type, modifier, name, distance, exit) => ({ maneuver: { type, modifier, exit }, name, distance });
    expect(turnsOf({ legs: [{ steps: [
      step('depart', 'left', 'A', 350), step('new name', 'straight', 'B', 100), step('continue', 'uturn', 'B', 455.4), step('roundabout', 'slight left', 'Faisal Avenue', 45, 2),
      step('exit roundabout', 'slight left', 'Faisal Avenue', 108), step('turn', 'left', '', 40), step('arrive', 'right', '', 0)
    ] }] })).toEqual([
      { kind: 'uturn', road: 'B', at: 450 }, { kind: 'roundabout', road: 'Faisal Avenue', at: 905, exit: 2 }, { kind: 'left', road: '', at: 1058 }, { kind: 'arrive', road: '', at: 1098 }
    ]);
  });
});
