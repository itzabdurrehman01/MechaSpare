// How long offers count, booking by itself, skipping, withdrawn offers, closed requests, sending again, the chat and the alerts.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/mechaspare-test';
process.env.PORT = '0';

const request = require('supertest');
const mongoose = require('mongoose');
const { app } = require('../server');
const { registerSocketHandlers } = require('../socket/socketHandlers');
const push = require('../services/pushService');
const { widenWaiting } = require('../utils/jobDispatch');

const [User, Mechanic, ServiceRequest, ChatMessage] = ['User', 'Mechanic', 'ServiceRequest', 'ChatMessage'].map((n) => require(`../models/${n}`));
const HERE = [33.72, 73.04];

describe('Offers and requests', () => {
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
      const user = await User.create({ name: `${key} Person`, email: `${n}@offer.test`, password: 'password123', phone: `+92300765466${n}`, role, phoneVerified: true, location: { type: 'Point', coordinates: HERE } });
      ids[key] = user._id;
      if (role === 'mechanic') mech[key] = await Mechanic.create({ user: user._id, licenseNumber: `OT-${n}`, specialties: ['Engine'], experience: 5, hourlyRate: 500, minPrice: 500, verificationStatus: 'approved', isVerified: true, availability: { isAvailable: true } });
      t[key] = (await request(app).post('/api/auth/login').send({ email: `${n}@offer.test`, password: 'password123' })).body.token;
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

  const make = (more = {}) => ServiceRequest.create({
    customer: ids.customer, status: 'pending', serviceType: 'repair', vehicle: { make: 'Suzuki', model: 'Mehran', year: 2015 }, issue: 'Battery - needs help',
    location: { type: 'Point', coordinates: HERE, address: 'F-7, Islamabad' }, pricing: { customerOffer: 2000 }, ...more
  });
  const feed = async (who) => (await call('get', '/mechanics/available-jobs', who)).body.jobs;
  const accept = async (who) => call('post', `/services/${job._id}/offers/${(await ServiceRequest.findById(job._id)).bids.find((b) => String(b.mechanic) === String(mech[who]._id))._id}/accept`, 'customer');
  const now = () => ServiceRequest.findById(job._id);

  test('an offer counts for 30 seconds; then it is gone for the customer and can be made again', async () => {
    await bid('zain', 2500);
    const { secondsLeft } = await offerOf('zain');
    expect(secondsLeft > 20 && secondsLeft <= 30).toBe(true);
    await ServiceRequest.updateOne({ _id: job._id }, { $set: { 'bids.0.expiresAt': new Date(Date.now() - 1000) } });
    expect(await offerOf('zain')).toBeUndefined();
    expect((await accept('zain')).status).toBe(404);
    expect((await feed('zain'))[0]).toMatchObject({ myBidStatus: 'expired', myBid: 2500, offersCount: 0 });
    expect((await bid('zain', 2400)).status).toBe(200);
    expect((await offerOf('zain')).price).toBe(2400);
  });

  test('“book the first who accepts my price” books only at that price', async () => {
    expect((await call('put', `/services/${job._id}/auto-accept`, 'other', { on: true })).status).toBe(404);
    expect((await call('put', `/services/${job._id}/auto-accept`, 'customer', { on: true })).body.autoAccept).toBe(true);
    expect((await bid('bilal', 2300)).body.booked).toBeUndefined();
    const both = await Promise.all([bid('zain', 2000), bid('bilal', 2000)]);
    expect(both.filter((r) => r.body.booked)).toHaveLength(1); // only one of two at the same moment
    const saved = await now();
    expect(saved).toMatchObject({ status: 'accepted', pricing: expect.objectContaining({ finalPrice: 2000 }) });
    expect(saved.bids.filter((b) => b.status === 'accepted')).toHaveLength(1);
  });

  test('getting a job or going offline takes the mechanic’s other offers back', async () => {
    const second = await make({ customer: ids.other });
    await bid('zain', 2500); await call('post', `/mechanics/jobs/${second._id}/bid`, 'zain', { amount: 2600 });
    expect((await accept('zain')).status).toBe(200);
    expect((await ServiceRequest.findById(second._id)).bids[0].status).toBe('withdrawn');
    expect(events('offer-withdrawn')).toEqual([expect.objectContaining({ rooms: [`user-${ids.other}`] })]);

    await call('post', `/mechanics/jobs/${second._id}/bid`, 'bilal', { amount: 2700 });
    await call('put', '/mechanics/availability', 'bilal', { isAvailable: false });
    expect((await ServiceRequest.findById(second._id)).bids[1].status).toBe('withdrawn');
    await call('put', '/mechanics/availability', 'bilal', { isAvailable: true });
  });

  test('a skipped request stays away, also after a new price, without a penalty', async () => {
    await bid('zain', 2500);
    expect((await call('post', `/mechanics/jobs/${job._id}/skip`, 'zain')).status).toBe(200);
    expect(await feed('zain')).toHaveLength(0);
    expect(await feed('bilal')).toHaveLength(1);
    expect(await offerOf('zain')).toBeUndefined();
    await call('put', `/services/${job._id}/offer`, 'customer', { amount: 2200 });
    expect(events('job-updated').map((e) => e.rooms[0])).toEqual([`mechanic-${mech.bilal._id}`]);
  });

  test('a request nobody took in time closes, and the customer is told', async () => {
    const told = jest.spyOn(push, 'toUser').mockImplementation(() => {});
    await ServiceRequest.collection.updateOne({ _id: job._id }, { $set: { createdAt: new Date(Date.now() - 121 * 60_000) } });
    const later = await make({ isScheduled: true, scheduleDate: new Date(Date.now() + 3600_000) });
    await Promise.all([widenWaiting(), widenWaiting()]);
    expect(await now()).toMatchObject({ status: 'cancelled', cancellation: expect.objectContaining({ by: 'system' }) });
    expect(told.mock.calls.filter(([, n]) => /No mechanic took/.test(n.title?.text || n.title))).toHaveLength(1);
    expect((await ServiceRequest.findById(later._id)).status).toBe('pending');
    expect((await call('get', `/services/${job._id}/offers`, 'customer')).body).toMatchObject({ status: 'cancelled', expired: true });
    told.mockRestore();
  });

  test('after the mechanic cancels, the same request goes out again, but not to them', async () => {
    await bid('zain', 2500); await accept('zain');
    expect((await call('post', `/services/${job._id}/again`, 'customer')).status).toBe(400); // still booked
    await call('put', `/services/${job._id}/cancel`, 'zain', { reason: 'My vehicle broke down' });
    sent = [];
    const again = (await call('post', `/services/${job._id}/again`, 'customer')).body.serviceRequest;
    expect(again).toMatchObject({ status: 'pending', issue: 'Brakes - needs help', pricing: expect.objectContaining({ customerOffer: 2000 }), bids: [] });
    expect(events('new-job').map((e) => e.rooms[0])).toEqual([`mechanic-${mech.bilal._id}`]);
    expect((await call('post', `/services/${job._id}/again`, 'customer')).status).toBe(409); // one at a time
    expect((await call('post', `/services/${job._id}/again`, 'other')).status).toBe(400);
  });

  test('the customer sees how many mechanics looked, each counted once', async () => {
    for (const who of ['zain', 'zain', 'bilal']) await call('post', `/mechanics/jobs/${job._id}/seen`, who);
    expect(events('request-seen').map((e) => e.body.seen)).toEqual([1, 2]);
    expect((await call('get', `/services/${job._id}/offers`, 'customer')).body.seen).toBe(2);
  });

  test('“almost there” is sent once, under 1 km, and sharing ends with the drive', async () => {
    const told = jest.spyOn(push, 'toUser').mockImplementation(() => {});
    const near = () => told.mock.calls.filter(([, n]) => /almost there/.test(n.title?.text || n.title)).length;
    const go = (km) => call('put', '/mechanics/location', 'zain', { lat: HERE[0] + km / 111.2, lng: HERE[1] });
    await bid('zain', 2500); await accept('zain');
    expect((await go(0.5)).body.driving).toBe(false); // hasn't set off
    await call('put', `/mechanics/jobs/${job._id}/status`, 'zain', { status: 'on_the_way' });
    expect((await go(3)).body.driving).toBe(true);
    expect(near()).toBe(0);
    await Promise.all([go(0.8), go(0.8)]); await go(0.4);
    expect(near()).toBe(1);
    expect(events('location-updated').every((e) => e.rooms.join() === `user-${ids.customer}`)).toBe(true); // not the other bidders
    await call('put', `/mechanics/jobs/${job._id}/status`, 'zain', { status: 'arrived' });
    expect((await go(0)).body.driving).toBe(false);
    told.mockRestore();
  });

  test('the chat is kept, and only the two of them can read or write it', async () => {
    await bid('bilal', 2600); await bid('zain', 2500); await accept('zain');
    // The real handlers, with stand-ins for the connections.
    let connect;
    registerSocketHandlers({
      use: () => {}, on: (event, fn) => { connect = fn; }, in: () => ({ fetchSockets: async () => [] }),
      to: (r) => app.get('io').to(r)
    }, { info: () => {}, warn: () => {}, error: () => {} });
    const open = (who) => {
      const on = {}; const errors = [];
      connect({ id: who, rooms: new Set(), join: () => {}, emit: (e, body) => errors.push(body), on: (e, fn) => { on[e] = fn; },
        data: { services: new Set(), user: { id: String(ids[who]), role: mech[who] ? 'mechanic' : 'customer', mechanicId: mech[who] ? String(mech[who]._id) : null } } });
      return { errors, join: () => on['join-service-room'](String(job._id)), write: (message) => on['chat-message']({ serviceId: String(job._id), message }) };
    };
    const [customer, zain, bilal] = ['customer', 'zain', 'bilal'].map(open);
    for (const p of [customer, zain, bilal]) await p.join();
    await customer.write('Blue gate'); await zain.write('On my way'); await bilal.write('Let me in');
    expect(events('new-message').map((e) => e.body.message)).toEqual(['Blue gate', 'On my way']);
    events('new-message').forEach((e) => expect(e.rooms).toEqual([`user-${ids.customer}`, `mechanic-${mech.zain._id}`]));
    expect(bilal.errors.map((e) => e.message)).toEqual(['Forbidden']);
    expect((await call('get', `/services/${job._id}/messages`, 'zain')).body.messages.map((m) => m.message)).toEqual(['Blue gate', 'On my way']);
    expect((await call('get', `/services/${job._id}/messages`, 'bilal')).status).toBe(403);
    expect((await call('get', `/services/${job._id}/messages`, 'other')).status).toBe(403);
    expect(await ChatMessage.countDocuments()).toBe(2);
  });
});
