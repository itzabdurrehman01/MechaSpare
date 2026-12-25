// Wider search, working hours, the best offer, fake requests and the emergency button.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/mechaspare-test';
process.env.PORT = '0';

const request = require('supertest');
const mongoose = require('mongoose');
const { app } = require('../server');
const mailer = require('../services/mailer');
const { worksAt, markBest, widenWaiting } = require('../utils/jobDispatch');
const { customerRecords } = require('../utils/jobRules');

const models = ['User', 'Mechanic', 'ServiceRequest', 'Settings', 'SafetyAlert', 'PriceModel'].map((n) => require(`../models/${n}`));
const [User, Mechanic, ServiceRequest, , SafetyAlert] = models;
const HERE = [33.72, 73.04];
const north = (km) => [HERE[0] + km / 111.2, HERE[1]];
const PASSWORD = 'password123';
const MINUTE = 60_000;

describe('Matching and safety', () => {
  const t = {}; const ids = {}; const mech = {};
  const call = (method, url, who, body) => {
    const r = request(app)[method](`/api${url}`);
    if (who) r.set({ Authorization: `Bearer ${t[who]}` });
    return body ? r.send(body) : r;
  };
  const place = (who, km) => User.updateOne({ _id: ids[who] }, { $set: { location: { type: 'Point', coordinates: north(km) } } });
  const ask = (more = {}) => call('post', '/services/request', 'customer', {
    serviceType: 'repair', problem: 'other', vehicle: { make: 'Suzuki', model: 'Mehran', year: 2015 }, issue: 'Something needs fixing', location: { coordinates: HERE, address: 'F-7, Islamabad' }, pricing: { customerOffer: 1500 }, ...more
  });
  const feed = async (who, km = 25) => (await call('get', `/mechanics/available-jobs?maxDistance=${km}`, who)).body.jobs;
  const offers = async (id) => (await call('get', `/services/${id}/offers`, 'customer')).body;
  const at = (who = 'zain', more = {}) => ServiceRequest.create({
    customer: ids.customer, mechanic: mech[who]._id, status: 'arrived', actualArrival: new Date(Date.now() - 6 * MINUTE), serviceType: 'repair', vehicle: { make: 'Suzuki', model: 'Mehran', year: 2015 },
    issue: 'Brakes - needs help', location: { type: 'Point', coordinates: HERE, address: 'F-7, Islamabad' }, pricing: { customerOffer: 2000, finalPrice: 2000 }, ...more
  });
  const fake = (id, who = 'zain') => call('post', `/job-rules/jobs/${id}/fake`, who, { note: 'Phone was off' });

  beforeAll(async () => {
    if (mongoose.connection.readyState !== 1) await new Promise((r, j) => { mongoose.connection.once('connected', r); mongoose.connection.once('error', j); });
    if (!/test/i.test(mongoose.connection.name)) throw new Error('Refusing to run against a real database');
    await Promise.all(models.map((m) => m.deleteMany({})));
    await Promise.all(models.map((m) => m.init()));
    const make = async (key, role, n) => {
      const user = await User.create({ name: `${key} Person`, email: `${n}@match.test`, password: PASSWORD, phone: `+92300765488${n}`, role, phoneVerified: true, location: { type: 'Point', coordinates: HERE } });
      ids[key] = user._id;
      if (role === 'mechanic') mech[key] = await Mechanic.create({ user: user._id, licenseNumber: `MT-${n}`, specialties: ['Engine'], experience: 5, hourlyRate: 500, minPrice: 500, verificationStatus: 'approved', isVerified: true });
      t[key] = (await request(app).post('/api/auth/login').send({ email: `${n}@match.test`, password: PASSWORD })).body.token;
    };
    await make('admin', 'admin', 1); await make('customer', 'customer', 2); await make('other', 'customer', 3); await make('zain', 'mechanic', 4); await make('bilal', 'mechanic', 5);
  });
  beforeEach(async () => {
    await Promise.all([ServiceRequest.deleteMany({}), SafetyAlert.deleteMany({}), User.updateMany({}, { $unset: { bookingPause: 1, emergencyContact: 1 } }),
      Mechanic.updateMany({}, { $set: { 'availability.isAvailable': true, 'availability.useHours': false } }), place('zain', 1), place('bilal', 1)]);
  });
  afterAll(async () => { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); });

  test('nobody within 25 km: the search steps out until it reaches someone', async () => {
    await place('zain', 40); await place('bilal', 80);
    const { serviceRequest: job, notifiedMechanics } = (await ask()).body;
    expect([notifiedMechanics, job.searchKm]).toEqual([1, 50]);
    expect(await feed('zain')).toEqual([expect.objectContaining({ _id: job._id, farAway: true })]);
    expect(await feed('bilal')).toEqual([]); // not asked yet
    await ServiceRequest.updateOne({ _id: job._id }, { $set: { searchWidenedAt: new Date(Date.now() - 3 * MINUTE) } });
    expect(await offers(job._id)).toMatchObject({ searchKm: 50 }); // the request itself is still new enough
    await ServiceRequest.collection.updateOne({ _id: new mongoose.Types.ObjectId(job._id) }, { $set: { createdAt: new Date(Date.now() - 4 * MINUTE) } });
    expect(await offers(job._id)).toMatchObject({ searchKm: 100, widened: true });
    expect(await feed('bilal')).toHaveLength(1);
  });

  test('distances are real in every direction', async () => {
    const { findNearbyMechanics } = require('../utils/jobDispatch');
    const found = async (spot, km) => { await User.updateOne({ _id: ids.zain }, { $set: { location: { type: 'Point', coordinates: spot } } }); await place('bilal', 500); return (await findNearbyMechanics(HERE, km)).length; };
    const east = (km) => [HERE[0], HERE[1] + km / 92.5];
    expect([await found(north(24), 25), await found(north(26), 25), await found(east(24), 25), await found(east(26), 25), await found(east(99), 100), await found(north(-99), 100)]).toEqual([1, 0, 1, 0, 1, 1]);
  });

  test('an unanswered request widens after 30 seconds: 3, 6, 10 km; one with an offer doesn’t', async () => {
    const job = (await ask()).body.serviceRequest;
    expect(await offers(job._id)).toMatchObject({ searchKm: 3, widened: false });
    await ServiceRequest.collection.updateOne({ _id: new mongoose.Types.ObjectId(job._id) }, { $set: { createdAt: new Date(Date.now() - 3 * MINUTE) } });
    await call('post', `/mechanics/jobs/${job._id}/bid`, 'zain', { amount: 1500 });
    expect(await offers(job._id)).toMatchObject({ searchKm: 3 });
    await ServiceRequest.updateOne({ _id: job._id }, { $set: { bids: [] } });
    // Several checks at once take only one step each time round.
    await place('zain', 5); await place('bilal', 8);
    await Promise.all([widenWaiting(), widenWaiting(), offers(job._id)]);
    expect([(await ServiceRequest.findById(job._id)).searchKm, (await feed('zain')).length, (await feed('bilal')).length]).toEqual([6, 1, 0]);
    await ServiceRequest.updateOne({ _id: job._id }, { $set: { searchWidenedAt: new Date(Date.now() - 31_000) } });
    expect(await offers(job._id)).toMatchObject({ searchKm: 10, widened: true, near: 2 });
    await place('bilal', 200);
    expect(await feed('bilal')).toEqual([]);
  });

  test('working hours, in Pakistan time and past midnight', async () => {
    const m = (start, end, workingDays = []) => ({ availability: { useHours: true, workingHours: { start, end }, workingDays } });
    const pk = (s) => new Date(`${s}:00+05:00`);
    expect(worksAt(m('09:00', '17:00'), pk('2026-12-25T09:00'))).toBe(true); // a Friday
    expect(worksAt(m('09:00', '17:00'), pk('2026-12-25T17:00'))).toBe(false);
    expect(worksAt(m('09:00', '17:00', ['Saturday']), pk('2026-12-25T10:00'))).toBe(false);
    expect(worksAt(m('20:00', '04:00', ['Friday']), pk('2026-12-26T03:00'))).toBe(true); // Friday's shift
    expect(worksAt(m('20:00', '04:00', ['Friday']), pk('2026-12-25T03:00'))).toBe(false); // Thursday's
    expect(worksAt({ availability: { useHours: false, workingHours: { start: '09:00', end: '09:01' } } }, pk('2026-12-25T23:00'))).toBe(true);
    // Only mechanics who work at the booked time are told.
    expect((await call('put', '/mechanics/availability', 'zain', { workingDays: [] })).status).toBe(400);
    expect((await call('put', '/mechanics/availability', 'zain', { useHours: true, workingHours: { start: '09:00', end: '17:00' }, workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] })).body.availability).toMatchObject({ useHours: true, isAvailable: true });
    const tomorrow = new Date(Date.now() + 5 * 3600_000 + 86400_000).toISOString().slice(0, 10);
    expect((await ask({ scheduleDate: pk(`${tomorrow}T12:00`).toISOString() })).body.notifiedMechanics).toBe(2);
    expect((await ask({ scheduleDate: pk(`${tomorrow}T20:00`).toISOString() })).body.notifiedMechanics).toBe(1);
  });

  test('the best offer weighs price, wait and rating', async () => {
    const o = (price, eta, rating = 0, ratingCount = 0) => ({ price, eta, mechanic: { rating, ratingCount } });
    const best = (list) => markBest(list).findIndex((x) => x.best);
    expect(markBest([o(1000, 10)])[0].best).toBeUndefined();
    expect(best([o(1000, 60), o(1050, 10)])).toBe(1);      // a little more money, much sooner
    expect(best([o(1000, 15), o(2000, 10)])).toBe(0);      // twice the price isn't worth 5 minutes
    expect(best([o(1000, 10, 2, 20), o(1050, 10, 4.9, 50)])).toBe(1);
    expect(best([o(1000, 10, 5, 1), o(1000, 10, 4.8, 100)])).toBe(1); // one lucky rating
    expect(markBest([o(1000, 5, 4.9, 9), o(1500, 30)])[0].bestFor).toEqual(['price', 'time', 'rating']);
    const job = (await ask()).body.serviceRequest;
    await call('post', `/mechanics/jobs/${job._id}/bid`, 'zain', { amount: 1500 });
    await call('post', `/mechanics/jobs/${job._id}/bid`, 'bilal', { amount: 1700 });
    expect((await offers(job._id)).offers.map((x) => [x.price, !!x.best])).toEqual([[1500, true], [1700, false]]);
  });

  test('nobody at the car: the mechanic reports it after waiting there', async () => {
    const job = await at('zain', { actualArrival: new Date() });
    expect((await fake(job._id)).body.message).toMatch(/wait 5 minutes/);
    await ServiceRequest.updateOne({ _id: job._id }, { $set: { actualArrival: new Date(Date.now() - 6 * MINUTE) } });
    await place('zain', 5);
    expect((await fake(job._id)).body.message).toMatch(/at the customer’s location/);
    await place('zain', 0.2);
    expect((await fake(job._id, 'bilal')).status).toBe(404);
    expect((await fake(job._id)).status).toBe(200);
    expect((await fake(job._id)).status).toBe(400);
    expect(await ServiceRequest.findById(job._id)).toMatchObject({ status: 'cancelled', cancellation: { by: 'mechanic', late: false } });
    expect((await call('get', `/services/${job._id}/status`, 'customer')).body.serviceRequest.fakeReport.note).toBeUndefined();
    // One report warns other mechanics but doesn't stop the customer.
    const open = (await ask()).body.serviceRequest;
    expect((await feed('bilal'))[0].customer).toEqual({ finished: 0, warning: 'fake' });
    await ServiceRequest.deleteOne({ _id: open._id });
    // The same mechanic again changes nothing; a second one does.
    await fake((await at())._id);
    expect((await ask()).status).toBe(201);
    await fake((await at('bilal'))._id, 'bilal');
    const refused = await ask();
    expect([refused.status, refused.body.message]).toEqual([403, expect.stringMatching(/nobody was at the car/)]);
    expect((await call('get', '/job-rules/pause', 'customer')).body.reason).toBe('fake');
  });

  test('an admin settles the report', async () => {
    const settle = (id, isFake, who = 'admin') => call('put', `/job-rules/fake-reports/${id}`, who, { fake: isFake });
    const [a, b] = [await at(), await at('bilal')];
    await fake(a._id); await fake(b._id, 'bilal');
    expect((await call('get', '/job-rules/fake-reports', 'customer')).status).toBe(403);
    const { reports } = (await call('get', '/job-rules/fake-reports', 'admin')).body;
    expect(reports.map((r) => [r.mechanic.name, r.note, r.customer.reports])).toEqual([['zain Person', 'Phone was off', 2], ['bilal Person', 'Phone was off', 2]]);
    expect((await settle(a._id, false, 'zain')).status).toBe(403);
    expect((await settle(a._id, false)).status).toBe(200);
    expect((await ask()).status).toBe(201); // cleared, so booking works again
    expect((await settle(b._id, true)).status).toBe(200);
    expect((await settle(b._id, false)).status).toBe(404);
    expect((await ask()).status).toBe(403);
    await call('delete', `/job-rules/pauses/${ids.customer}`, 'admin');
    expect((await ask()).status).toBe(201);
    expect((await customerRecords([ids.customer]))[String(ids.customer)].warning).toBeNull(); // forgiven
  });

  test('the emergency button reaches admins once, with both people’s numbers', async () => {
    const sent = jest.spyOn(mailer, 'sendQuietly').mockResolvedValue();
    const job = await at('zain', { status: 'in_progress' });
    const press = (who, body = {}) => call('post', '/safety/alerts', who, { job: String(job._id), ...body });
    expect((await press('other')).status).toBe(404);
    expect((await press('bilal')).status).toBe(404);
    expect((await press('admin')).status).toBe(403);
    expect((await Promise.all([press('customer'), press('customer', { coordinates: north(2) })])).map((r) => r.status)).toEqual([201, 201]);
    await new Promise((r) => setTimeout(r, 200));
    expect(sent).toHaveBeenCalledTimes(1);
    expect(sent.mock.calls[0][0].html).toMatch(/\+923007654882[\s\S]*\+923007654884/);
    await press('zain');
    expect((await call('get', '/safety/alerts', 'customer')).status).toBe(403);
    const { alerts } = (await call('get', '/safety/alerts', 'admin')).body;
    expect(alerts.map((x) => [x.role, x.other.name, x.live])).toEqual([['mechanic', 'customer Person', false], ['customer', 'zain Person', true]]);
    expect((await call('put', `/safety/alerts/${alerts[0]._id}/close`, 'admin', { note: 'Called, all fine' })).status).toBe(200);
    expect((await call('get', '/safety/alerts', 'admin')).body.alerts).toHaveLength(1);
    sent.mockRestore();
  });

  test('an emergency contact is saved, checked and removed', async () => {
    const save = (phone, name = 'Ali') => call('put', '/safety/contact', 'customer', { name, phone });
    expect((await save('12345')).status).toBe(400);
    expect((await save('0300 1234567')).body.contact).toEqual({ name: 'Ali', phone: '+923001234567' });
    expect((await call('get', '/safety/contact', 'customer')).body.contact.name).toBe('Ali');
    expect((await call('get', '/safety/contact', 'other')).body.contact).toBeNull();
    expect((await save('', '')).body.contact).toBeNull();
  });
});
