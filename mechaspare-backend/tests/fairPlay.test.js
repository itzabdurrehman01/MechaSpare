// Suggested prices, changing a request, booking someone again, cancellation fees, visit-only jobs,
// the wallet, selfies, ratings, safety reports, trusted contacts and the admin's tools for them.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/mechaspare-test';
process.env.PORT = '0';

const request = require('supertest');
const mongoose = require('mongoose');
const { app } = require('../server');
const push = require('../services/pushService');
const { suggest } = require('../services/suggestedPrice');
const { rank, whyNot } = require('../utils/jobDispatch');
const { balanceFor } = require('../utils/payouts');
const { ownerTag } = require('../services/storage');

const load = (n) => require(`../models/${n}`);
const [User, Mechanic, ServiceRequest, Settings, WalletEntry, TopUp, Dispute] = ['User', 'Mechanic', 'ServiceRequest', 'Settings', 'WalletEntry', 'TopUp', 'Dispute'].map(load);
const HERE = [33.72, 73.04];
const north = (km) => [HERE[0] + km / 111.2, HERE[1]];
const PASSWORD = 'password123';
const DAY_TIME = '2027-03-10T07:00:00Z'; const NIGHT = '2027-03-10T19:00:00Z'; // noon and midnight in Pakistan
const MIN = 60_000;

describe('Fair play', () => {
  const t = {}; const ids = {}; const mech = {};
  const call = (method, url, who, body) => {
    const r = request(app)[method](`/api${url}`);
    if (who) r.set({ Authorization: `Bearer ${t[who]}` });
    return body ? r.send(body) : r;
  };
  const vehicle = { make: 'Suzuki', model: 'Mehran', year: 2015 };
  const ask = (more = {}, who = 'customer') => call('post', '/services/request', who, {
    serviceType: 'repair', problem: 'other', vehicle, issue: 'Something needs fixing', location: { coordinates: HERE, address: 'F-7, Islamabad' }, pricing: { customerOffer: 2000 }, ...more
  });
  const booked = (status = 'on_the_way', more = {}) => ServiceRequest.create({
    customer: ids.customer, mechanic: mech.zain._id, status, serviceType: 'repair', vehicle, issue: 'Brakes - needs help', acceptedAt: new Date(Date.now() - 10 * MIN), leftAt: new Date(Date.now() - 5 * MIN), actualArrival: status === 'on_the_way' ? undefined : new Date(),
    location: { type: 'Point', coordinates: HERE, address: 'F-7, Islamabad' }, pricing: { customerOffer: 2000, finalPrice: 2000 }, ...more
  });
  const feed = async (who, km = 25) => (await call('get', `/mechanics/available-jobs?maxDistance=${km}`, who)).body.jobs;
  const offers = async (id) => (await call('get', `/services/${id}/offers`, 'customer')).body;
  const bid = (id, who, amount, more = {}) => call('post', `/mechanics/jobs/${id}/bid`, who, { amount, ...more });
  const now = (id) => ServiceRequest.findById(id);
  const set = (body) => call('put', '/admin/settings', 'admin', body);
  const finish = async (id, who = 'zain') => call('put', `/mechanics/jobs/${id}/status`, who, { status: 'completed' });

  beforeAll(async () => {
    if (mongoose.connection.readyState !== 1) await new Promise((r, j) => { mongoose.connection.once('connected', r); mongoose.connection.once('error', j); });
    if (!/test/i.test(mongoose.connection.name)) throw new Error('Refusing to run against a real database');
    await mongoose.connection.dropDatabase();
    await Promise.all([User, Mechanic, ServiceRequest, Settings, WalletEntry, TopUp, Dispute].map((m) => m.init()));
    const make = async (key, role, n) => {
      const user = await User.create({ name: `${key} Person`, email: `${n}@fair.test`, password: PASSWORD, phone: `+92300765422${n}`, role, phoneVerified: true, location: { type: 'Point', coordinates: HERE } });
      ids[key] = user._id;
      if (role === 'mechanic') mech[key] = await Mechanic.create({ user: user._id, licenseNumber: `FP-${n}`, specialties: ['General'], experience: 5, hourlyRate: 500, minPrice: 500, verificationStatus: 'approved', isVerified: true, selfies: [{ key: 'private/documents/x.jpg', status: 'approved' }] });
      t[key] = (await request(app).post('/api/auth/login').send({ email: `${n}@fair.test`, password: PASSWORD })).body.token;
    };
    await make('admin', 'admin', 1); await make('customer', 'customer', 2); await make('other', 'customer', 3); await make('zain', 'mechanic', 4); await make('bilal', 'mechanic', 5);
    await require('../services/areaPrices').train();
  });
  beforeEach(async () => {
    await Promise.all([ServiceRequest.deleteMany({}), Dispute.deleteMany({}), TopUp.deleteMany({}), WalletEntry.deleteMany({}), User.updateMany({}, { $unset: { bookingPause: 1, trustedContacts: 1, emergencyContact: 1 }, $set: { location: { type: 'Point', coordinates: HERE } } }),
      Mechanic.updateMany({}, { $set: { specialties: ['General'], 'availability.isAvailable': true, reviews: [], rating: { average: 0, count: 0 } }, $unset: { vehicleTypes: 1, workshop: 1, letDowns: 1, ratingWarnedAt: 1 } })]);
  });
  afterEach(() => jest.restoreAllMocks());
  afterAll(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });

  describe('the suggested price', () => {
    const price = (more = {}) => suggest({ job: 'battery', at: HERE, when: DAY_TIME, ...more });

    test('is higher at night and for a bigger vehicle, and says why', async () => {
      const [day, night, truck, bike] = await Promise.all([price(), price({ when: NIGHT }), price({ vehicle: 'truck' }), price({ vehicle: 'motorcycle' })]);
      expect(day).toMatchObject({ factor: 1, why: [] });
      expect(night).toMatchObject({ factor: 1.25, why: ['night'] });
      expect(Math.abs(night.fair - day.fair * 1.25)).toBeLessThanOrEqual(60);
      expect(truck).toMatchObject({ factor: 1.5, why: ['vehicle'] });
      expect(bike.fair).toBeLessThan(day.fair);
      for (const r of [day, night, truck]) {
        expect(r.min).toBeGreaterThanOrEqual(r.fair * 0.7);
        expect(r.max).toBeLessThanOrEqual(r.fair * 2);
      }
    });

    test('goes up with open requests for each free mechanic, up to half as much again', async () => {
      await set({ nightPercent: 0 });
      expect((await price({ when: undefined })).factor).toBe(1);
      const other = () => booked('pending', { customer: ids.other, mechanic: undefined, expiresAt: new Date(Date.now() + 5 * MIN) });
      await other(); await other(); await other();
      expect(await price({ when: undefined })).toMatchObject({ factor: 1.5, why: ['demand'] });
      expect((await price({ when: undefined, customer: ids.other })).factor).toBe(1); // their own don't count
      const seen = (await request(app).get('/api/area-prices/estimate').query({ job: 'battery', lat: HERE[0], lng: HERE[1], vehicle: 'suv' })).body;
      expect(seen).toMatchObject({ mechanicsNearby: 2, range: expect.objectContaining({ why: ['demand', 'vehicle'] }) });
      await set({ nightPercent: 25 });
    });

    test('jobs an admin turned off can’t be booked', async () => {
      await set({ jobsOff: ['battery'] });
      expect((await call('get', '/settings/public')).body.jobsOff).toEqual(['battery']);
      const { fair } = await price({ when: undefined });
      expect((await ask({ problem: 'battery', pricing: { customerOffer: fair } })).body.message).toMatch(/don’t offer/);
      await set({ jobsOff: [] });
    });
  });

  describe('who gets a request', () => {
    test('skills, the type of vehicle, and a workshop when the customer wants to come', () => {
      const m = (more) => ({ specialties: ['Engine'], ...more });
      expect(whyNot(m(), { problem: 'brakes', vehicle: {} })).toMatch(/Brakes/);
      expect(whyNot(m({ specialties: ['General'] }), { problem: 'brakes', vehicle: {} })).toBeNull();
      expect(whyNot(m(), { problem: 'tyre', vehicle: {} })).toBeNull();
      expect(whyNot(m({ vehicleTypes: ['motorcycle'] }), { vehicle: { type: 'car' } })).toMatch(/type of vehicle/);
      expect(whyNot(m(), { place: 'workshop', vehicle: {} })).toMatch(/workshop/);
      expect(whyNot(m({ workshop: { coordinates: HERE } }), { place: 'workshop', vehicle: {} })).toBeNull();
    });

    test('closer and more reliable mechanics hear first; people on a job aren’t disturbed', async () => {
      const at = (who, km) => ({ _id: mech[who]._id, rating: { count: 0 }, user: { location: { coordinates: north(km) } } });
      const job = { location: { coordinates: HERE } };
      expect((await rank([at('zain', 2.5), at('bilal', 0.5)], job)).map((m) => String(m._id))).toEqual([String(mech.bilal._id), String(mech.zain._id)]);
      await ServiceRequest.create([1, 2, 3].map(() => ({ customer: ids.other, mechanic: mech.bilal._id, status: 'cancelled', cancellation: { by: 'mechanic', late: true, at: new Date() }, serviceType: 'repair', vehicle, issue: 'Brakes - needs help', location: { type: 'Point', coordinates: HERE }, pricing: { customerOffer: 1 } })));
      expect(String((await rank([at('zain', 0.6), at('bilal', 0.5)], job))[0]._id)).toBe(String(mech.zain._id));
      await booked('in_progress');
      expect((await ask({}, 'other')).body.notifiedMechanics).toBe(1);
    });

    test('a request keeps its vehicle, landmark, voice note and place; the mechanic sees them and says when they’ll come', async () => {
      const { serviceRequest: job } = (await ask({ vehicle: { ...vehicle, type: 'suv', fuel: 'diesel' }, landmark: 'Next to the pump', voiceNote: '/uploads/voice/a.webm', place: 'home' })).body;
      expect((await feed('zain'))[0]).toMatchObject({ vehicleKind: 'suv', fuel: 'diesel', landmark: 'Next to the pump', voiceNote: '/uploads/voice/a.webm', place: 'home' });
      expect((await ask({ voiceNote: 'https://example.com/a.webm' })).status).toBe(400);
      expect((await bid(job._id, 'zain', 1900)).body.message).toMatch(/can’t be lower/);
      expect((await bid(job._id, 'zain', 2300, { eta: 17 })).status).toBe(200);
      expect((await offers(job._id)).offers[0]).toMatchObject({ eta: 17, etaSaid: true, mechanic: expect.objectContaining({ isNew: true, verified: true }) });
    });
  });

  test('a new price takes the old offers back and gives the request more time', async () => {
    const { serviceRequest: job } = (await ask()).body;
    await bid(job._id, 'zain', 2500);
    await ServiceRequest.updateOne({ _id: job._id }, { $set: { expiresAt: new Date(Date.now() + MIN) } });
    expect((await call('put', `/services/${job._id}/offer`, 'customer', { amount: 2400 })).status).toBe(200);
    expect(await offers(job._id)).toMatchObject({ offers: [], customerOffer: 2400 });
    expect((await now(job._id)).expiresAt - Date.now()).toBeGreaterThan(4 * MIN);
    expect((await feed('zain'))[0].myBidStatus).toBeNull(); // free to answer again
    expect((await bid(job._id, 'zain', 2400)).status).toBe(200);
  });

  test('nobody answers in 5 minutes: it ends with a higher price to try, and goes out again at that price', async () => {
    const { serviceRequest: job } = (await ask()).body;
    await ServiceRequest.updateOne({ _id: job._id }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    expect(await offers(job._id)).toMatchObject({ expired: true, higherOffer: 2300 });
    const again = await call('post', `/services/${job._id}/again`, 'customer', { amount: 2300 });
    expect(again.body.serviceRequest.pricing.customerOffer).toBe(2300);
  });

  test('two customers can’t book the same mechanic at the same moment', async () => {
    const [a, b] = [(await ask()).body.serviceRequest, (await ask({}, 'other')).body.serviceRequest];
    await bid(a._id, 'zain', 2100); await bid(b._id, 'zain', 2200);
    const take = async (job, who) => call('post', `/services/${job._id}/offers/${(await now(job._id)).bids[0]._id}/accept`, who);
    const done = await Promise.all([take(a, 'customer'), take(b, 'other')]);
    expect(done.map((r) => r.status).filter((s) => s === 200)).toHaveLength(1);
    expect(await ServiceRequest.countDocuments({ mechanic: mech.zain._id, status: 'accepted' })).toBe(1);
  });

  describe('changing a request instead of cancelling', () => {
    test('while waiting: offers have to be made again, near the new place', async () => {
      const { serviceRequest: job } = (await ask()).body;
      await bid(job._id, 'zain', 2500);
      const res = await call('put', `/services/${job._id}/details`, 'customer', { location: { coordinates: north(20), address: 'New spot, Murree' }, problem: 'brakes', issue: 'Brakes - needs help', serviceType: 'repair', landmark: 'Blue gate', amount: 4000 });
      expect(res.status).toBe(200);
      const saved = await now(job._id);
      expect(saved).toMatchObject({ problem: 'brakes', landmark: 'Blue gate', searchKm: 25 }); // nobody nearer than 20 km
      expect(saved.location).toMatchObject({ address: 'New spot, Murree', city: 'Murree' });
      expect(saved.pricing.range.fair).toBeGreaterThan(0);
      expect((await offers(job._id)).offers).toEqual([]);
      expect((await call('put', `/services/${job._id}/details`, 'other', { landmark: 'x' })).status).toBe(404);
    });

    test('after booking: the mechanic agrees before setting off, or cancels without it counting', async () => {
      const job = await booked('accepted');
      expect((await call('put', `/services/${job._id}/details`, 'customer', { landmark: 'Red shop' })).status).toBe(200);
      const go = () => call('put', `/mechanics/jobs/${job._id}/status`, 'zain', { status: 'on_the_way' });
      expect((await go()).body.message).toMatch(/changed this job/);
      const { change } = (await call('get', '/mechanics/active-job', 'zain')).body.job;
      expect(change.what).toEqual(['landmark']);
      expect((await call('post', `/mechanics/jobs/${job._id}/agree-change`, 'zain', { at: new Date(0) })).status).toBe(409);
      expect((await call('post', `/mechanics/jobs/${job._id}/agree-change`, 'zain', { at: change.at })).status).toBe(200);
      expect((await go()).status).toBe(200);
      expect((await call('put', `/services/${job._id}/details`, 'customer', { landmark: 'Too late' })).status).toBe(409);
    });
  });

  test('booking the same mechanic again: only they see it for 2 minutes', async () => {
    const { serviceRequest: job } = (await ask({ askFirst: mech.zain._id })).body;
    expect((await feed('zain'))[0].askedYou).toBe(true);
    expect(await feed('bilal')).toEqual([]);
    expect((await bid(job._id, 'bilal', 2500)).status).toBe(404);
    expect((await offers(job._id)).asking).toMatchObject({ name: 'zain Person' });
    await call('post', `/mechanics/jobs/${job._id}/skip`, 'zain');
    expect(await feed('bilal')).toHaveLength(1);

    const second = (await ask({ askFirst: mech.zain._id })).body.serviceRequest;
    await ServiceRequest.updateOne({ _id: second._id }, { $set: { 'askFirst.until': new Date(Date.now() - 1000) } });
    expect((await offers(second._id)).asking).toBeNull();
    expect((await feed('bilal')).map((j) => j._id)).toContain(second._id);
    await booked('in_progress', { customer: ids.other });
    expect((await ask({ askFirst: mech.zain._id })).body).toMatchObject({ askEveryone: true });
  });

  describe('cancelling', () => {
    const cancel = (id, who, reason) => call('put', `/services/${id}/cancel`, who, { reason });

    test('free within two minutes; after that the trip is on the next bill and reaches the right mechanic', async () => {
      await set({ commissionPercent: 10 });
      const early = await booked('on_the_way', { acceptedAt: new Date() });
      expect((await cancel(early._id, 'customer', 'Changed my mind')).body.warning).toBe('');
      const job = await booked('on_the_way');
      expect((await call('get', `/services/${job._id}/status`, 'customer')).body.serviceRequest.cancelling.fee).toBe(200);
      expect((await cancel(job._id, 'customer', 'Fixed it myself')).body.warning).toMatch(/PKR 200/);
      expect((await call('get', '/services/fees', 'customer')).body.total).toBe(200);

      // The next job is done by someone else, who is paid in cash.
      const next = await booked('in_progress', { mechanic: mech.bilal._id, extras: [{ label: 'New battery', amount: 1000, kind: 'part', status: 'approved' }], pricing: { customerOffer: 2000, finalPrice: 3000 } });
      expect((await finish(next._id, 'bilal')).status).toBe(200);
      expect((await now(next._id)).pricing.finalPrice).toBe(3200);
      expect((await call('get', '/services/fees', 'customer')).body.total).toBe(0);
      await call('post', '/payments/confirm-payment', 'customer', { serviceRequestId: next._id, method: 'cash', amount: 3200 });
      expect((await balanceFor(mech.bilal._id)).balance).toBe(-200 - 200); // the fee, and 10% of the work but not of the part
      expect((await balanceFor(mech.zain._id)).balance).toBe(200);
      expect((await now(job._id)).cancellation.fee.status).toBe('collected');
    });

    test('at the car: the visit fee; an admin can let the customer off', async () => {
      const job = await booked('arrived');
      expect((await cancel(job._id, 'customer', 'Other')).body.warning).toMatch(/PKR 500/);
      const { fees } = (await call('get', '/admin/cancellations', 'admin')).body;
      expect(fees[0].fee).toMatchObject({ amount: 500, kind: 'visit', status: 'due' });
      expect((await call('put', `/admin/cancellations/${job._id}`, 'admin', { waive: true })).status).toBe(200);
      expect((await call('get', '/services/fees', 'customer')).body.total).toBe(0);
    });

    test('a mechanic who cancels at the car must say why; it costs stars until an admin finds it fair', async () => {
      await Mechanic.updateOne({ _id: mech.zain._id }, { $set: { reviews: Array.from({ length: 5 }, () => ({ rating: 5 })) } });
      const job = await booked('arrived');
      expect((await cancel(job._id, 'zain')).status).toBe(400);
      expect((await cancel(job._id, 'zain', 'My tools were stolen')).status).toBe(200);
      const stars = async () => (await Mechanic.findById(mech.zain._id)).rating.average;
      expect(await stars()).toBeCloseTo(4.9);
      expect((await call('get', '/admin/cancellations', 'admin')).body.reviews).toHaveLength(1);
      expect((await call('put', `/admin/cancellations/${job._id}`, 'admin', { fair: true })).status).toBe(200);
      expect(await stars()).toBe(5);
    });
  });

  test('the customer refuses a needed extra cost: the job ends with the visit fee', async () => {
    const job = await booked('in_progress', { extras: [{ label: 'Bulb', amount: 300, kind: 'part', status: 'approved' }], pricing: { customerOffer: 2000, finalPrice: 2300 } });
    const close = () => call('post', `/job-rules/jobs/${job._id}/visit-only`, 'zain');
    expect((await close()).status).toBe(400);
    await ServiceRequest.updateOne({ _id: job._id }, { $push: { extras: { label: 'Alternator', amount: 9000, kind: 'part', status: 'declined' } } });
    expect((await close()).status).toBe(200);
    const done = await now(job._id);
    expect(done).toMatchObject({ status: 'completed', visitOnly: true });
    expect([done.pricing.finalPrice, !!done.guarantee?.until]).toEqual([800, false]);
  });

  test('at a workshop the mechanic doesn’t travel', async () => {
    const job = await booked('accepted', { place: 'workshop' });
    expect((await call('put', `/mechanics/jobs/${job._id}/status`, 'zain', { status: 'arrived' })).status).toBe(200);
    expect((await call('put', `/services/${job._id}/cancel`, 'customer', { reason: 'x' })).body.warning).not.toMatch(/PKR/);
  });

  describe('the wallet', () => {
    test('a top-up counts once an admin sees the money; below the minimum there are no new offers', async () => {
      await WalletEntry.create({ mechanic: mech.zain._id, type: 'commission', amount: -1500, key: 'c1' });
      const { serviceRequest: job } = (await ask()).body;
      expect((await bid(job._id, 'zain', 2100)).body).toMatchObject({ code: 'wallet' });
      expect((await call('get', '/wallet/mine', 'zain')).body).toMatchObject({ balance: -1500, minimum: -1000, blocked: true });
      const add = (reference = 'TX-1001') => call('post', '/wallet/topups', 'zain', { amount: 1000, reference });
      expect((await add()).status).toBe(400); // no account to send to yet
      await set({ transferAccounts: [{ method: 'JazzCash', title: 'MechaSpare', number: '03001234567' }] });
      expect((await add()).status).toBe(201);
      expect((await add('TX-1002')).status).toBe(400); // one at a time
      const { topups } = (await call('get', '/wallet/topups', 'admin')).body;
      const got = () => call('put', `/wallet/topups/${topups[0]._id}`, 'admin', { received: true });
      const both = await Promise.all([got(), got()]);
      expect(both.map((r) => r.status).sort()).toEqual([200, 404]);
      const mine = (await call('get', '/wallet/mine', 'zain')).body;
      expect([mine.balance, mine.entries.map((e) => e.type).sort()]).toEqual([-500, ['commission', 'topup']]);
      expect((await add()).body.message).toMatch(/already used/);
      expect((await bid(job._id, 'zain', 2100)).status).toBe(200);
      expect((await call('get', '/wallet/topups', 'zain')).status).toBe(403);
    });

    test('rows can’t be changed; a mistake is put right with another row', async () => {
      const row = await WalletEntry.create({ mechanic: mech.zain._id, type: 'topup', amount: 500, key: 'k1' });
      await expect(WalletEntry.updateOne({ _id: row._id }, { $set: { amount: 5000 } })).rejects.toThrow(/can’t be changed/);
      row.amount = 9; await expect(row.save()).rejects.toThrow(/can’t be changed/);
      const fix = () => call('post', '/wallet/adjust', 'admin', { mechanic: mech.zain._id, amount: -500, note: 'Counted twice', key: 'abcd-1234' });
      expect((await fix()).body.balance).toBe(0);
      expect((await fix()).body.balance).toBe(0); // pressed twice
    });
  });

  describe('selfies', () => {
    const { stateOf } = require('../utils/selfie');
    const old = (days, status = 'approved') => Mechanic.findOneAndUpdate({ _id: mech.zain._id }, { $set: { selfies: [{ key: `private/documents/${ids.zain}-old.jpg`, status, takenAt: new Date(Date.now() - days * 86400_000) }] } }, { returnDocument: 'after' }).select('+selfies');
    afterAll(() => old(0));

    test('every 7 days; mechanics from before selfies get a week first', async () => {
      expect((await stateOf(await old(6))).blocked).toBeNull();
      expect((await stateOf(await old(8))).blocked).toMatch(/selfie check/);
      expect((await call('put', '/mechanics/availability', 'zain', { isAvailable: true })).body.code).toBe('selfie');
      const none = await Mechanic.findOneAndUpdate({ _id: mech.zain._id }, { $set: { selfies: [] } }, { returnDocument: 'after' }).select('+selfies');
      expect(await stateOf(none)).toMatchObject({ status: 'none', blocked: null });
      const later = await Mechanic.findById(mech.zain._id);
      expect((await stateOf(later, Date.now() + 8 * 86400_000)).blocked).toMatch(/selfie check/);
      expect(JSON.stringify((await call('get', '/mechanics/profile', 'zain')).body)).not.toMatch(/selfies/);
    });

    test('it needs a fresh instruction; one that doesn’t match takes the mechanic offline', async () => {
      await old(8);
      const key = `private/documents/${ids.zain}-new.jpg`;
      const send = () => call('post', '/mechanic-docs/selfie', 'zain', { key });
      expect((await send()).status).toBe(400);
      expect((await call('post', '/mechanic-docs/selfie/prompt', 'zain')).body.prompt).toBeTruthy();
      expect((await call('post', '/mechanic-docs/selfie', 'zain', { key: `private/documents/${ids.bilal}-new.jpg` })).status).toBe(403);
      expect((await send()).body).toMatchObject({ status: 'pending', blocked: null });
      const [s] = (await call('get', '/mechanic-docs/selfies', 'admin')).body.selfies;
      expect(s).toMatchObject({ key, name: 'zain Person' });
      expect((await call('put', `/mechanic-docs/selfies/${s.mechanic}/${s._id}`, 'admin', { status: 'rejected' })).status).toBe(200);
      expect((await Mechanic.findById(mech.zain._id)).availability.isAvailable).toBe(false);
      expect((await call('get', '/mechanic-docs/selfie', 'zain')).body.blocked).toMatch(/couldn’t match/);
    });
  });

  describe('ratings', () => {
    const rate = async (rating, more = {}) => call('post', `/services/${(await booked('completed'))._id}/rate`, 'customer', { rating, ...more });
    const had = (n, rating) => Mechanic.updateOne({ _id: mech.zain._id }, { $set: { reviews: Array.from({ length: n }, () => ({ rating })) } });

    test('tags both ways; only the last 100 count; “New” until 5', async () => {
      await had(3, 5);
      expect((await rate(5, { tags: ['Punctual', 'Nonsense'] })).status).toBe(400);
      expect((await rate(5, { tags: ['Punctual', 'Fair price'] })).status).toBe(200);
      const seen = async () => (await call('get', `/mechanics/${mech.zain._id}/public`, 'customer')).body.mechanic;
      expect(await seen()).toMatchObject({ isNew: true, tags: [{ tag: 'Punctual', count: 1 }, { tag: 'Fair price', count: 1 }] });
      await had(150, 1); await Mechanic.updateOne({ _id: mech.zain._id }, { $push: { reviews: { $each: Array.from({ length: 99 }, () => ({ rating: 5 })) } } });
      await rate(5);
      expect((await seen()).rating).toEqual({ average: 5, count: 250 });
      const job = await booked('completed');
      expect((await call('post', `/mechanics/jobs/${job._id}/rate-customer`, 'zain', { rating: 4, tags: ['Clear location'] })).status).toBe(200);
      expect((await now(job._id)).rating.mechanicTags).toEqual(['Clear location']);
    });

    test('below 4.2 a warning, below 3.8 the account stops until an admin looks', async () => {
      const told = jest.spyOn(push, 'toUser').mockImplementation(() => {});
      await had(20, 4); await rate(4); await rate(4);
      expect(told.mock.calls.filter(([, n]) => /getting low/.test(n.title?.text || n.title))).toHaveLength(1);
      await had(20, 3); await rate(3);
      expect((await call('get', '/job-rules/pause', 'zain')).body.reason).toBe('rating');
      const { serviceRequest: job } = (await ask()).body;
      expect((await bid(job._id, 'zain', 2100)).body.code).toBe('paused');
      expect((await call('delete', `/job-rules/pauses/${ids.zain}`, 'admin')).status).toBe(200);
      await rate(3); // some time to improve
      expect((await call('get', '/job-rules/pause', 'zain')).body.until).toBeNull();
    });
  });

  test('a safety report stops both accounts until it’s settled; a mechanic can report too', async () => {
    const job = await booked('completed');
    const report = (who, reason = 'safety') => call('post', '/disputes', who, { kind: 'service', ref: job._id, reason, details: 'They threatened me with a knife' });
    expect((await report('other')).status).toBe(404);
    expect((await report('bilal')).status).toBe(404);
    expect((await report('zain')).status).toBe(201);
    for (const who of ['customer', 'zain']) expect((await call('get', '/job-rules/pause', who)).body.reason).toBe('review');
    expect((await ask()).status).toBe(403);
    expect((await call('get', '/disputes/mine', 'customer')).body.disputes).toEqual([]); // they aren't shown who said what
    const [d] = (await call('get', '/disputes?status=open', 'admin')).body.disputes;
    expect(d).toMatchObject({ reportedBy: 'mechanic', froze: true });
    expect((await call('put', `/disputes/${d._id}/resolve`, 'admin', { status: 'resolved', resolution: 'We spoke to both people' })).status).toBe(200);
    for (const who of ['customer', 'zain']) expect((await call('get', '/job-rules/pause', who)).body.until).toBeNull();
  });

  test('up to 5 trusted contacts, and older apps still see the first', async () => {
    const people = (n) => Array.from({ length: n }, (_, i) => ({ name: `P${i}`, phone: `0300 123456${i}` }));
    expect((await call('put', '/safety/contacts', 'customer', { contacts: people(6) })).status).toBe(400);
    expect((await call('put', '/safety/contacts', 'customer', { contacts: people(5) })).body.contacts).toHaveLength(5);
    expect((await call('get', '/safety/contact', 'customer')).body.contact).toEqual({ name: 'P0', phone: '+923001234560' });
    await call('put', '/safety/contact', 'customer', { name: 'New first', phone: '03009999999' });
    expect((await call('get', '/safety/contacts', 'customer')).body.contacts.map((c) => c.name)).toEqual(['New first', 'P1', 'P2', 'P3', 'P4']);
  });

  test('a profile photo must be the person’s own upload', async () => {
    const mine = `/uploads/avatars/${ownerTag(ids.customer)}-a.jpg`;
    expect((await call('post', '/users/upload-avatar', 'customer', { avatarUrl: 'https://example.com/a.jpg' })).status).toBe(400);
    expect((await call('post', '/users/upload-avatar', 'other', { avatarUrl: mine })).status).toBe(400);
    expect((await call('post', '/users/upload-avatar', 'customer', { avatarUrl: mine })).body.avatar).toBe(mine);
  });

  test('the admin sees everything live, why jobs were cancelled, and can shut an account out', async () => {
    await booked('on_the_way'); await ask({}, 'other');
    const live = (await call('get', '/admin/live', 'admin')).body;
    expect(live.jobs.map((j) => j.status).sort()).toEqual(['on_the_way', 'pending']);
    expect(live.mechanics.find((m) => m.name === 'zain Person').busy).toBe(true);
    expect((await call('get', '/admin/live', 'customer')).status).toBe(403);

    const ban = (who, banned, reason) => call('put', `/admin/users/${ids[who]}/ban`, 'admin', { banned, reason });
    expect((await ban('customer', true, 'Fake accounts')).status).toBe(409); // on a job
    await call('put', `/services/${(await ServiceRequest.findOne({ status: 'pending' }))._id}/cancel`, 'other', { reason: 'Found help nearby' });
    expect((await call('get', '/admin/analytics/overview', 'admin')).body.cancelReasons).toEqual([{ by: 'customer', reason: 'Found help nearby', count: 1 }]);
    expect((await ban('other', true)).status).toBe(400);
    expect((await ban('admin', true, 'Fake accounts')).status).toBe(404);
    expect((await ban('other', true, 'Fake accounts')).status).toBe(200);
    expect((await call('get', '/users/profile', 'other')).status).toBe(401);
    expect((await ban('other', false)).status).toBe(200);
    expect((await call('get', '/users/profile', 'other')).status).toBe(200);
  });
});
