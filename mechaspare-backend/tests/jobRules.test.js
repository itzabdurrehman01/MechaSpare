// Extra costs, the start code, late cancellations and the repair guarantee.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/mechaspare-test';
process.env.PORT = '0';

const request = require('supertest');
const mongoose = require('mongoose');
const { app } = require('../server');
const rules = require('../utils/jobRules');
const storage = require('../services/storage');
const { jobReceipt } = require('../utils/receipt');

const models = ['User', 'Mechanic', 'ServiceRequest', 'Settings', 'Dispute', 'PriceModel'].map((n) => require(`../models/${n}`));
const [User, Mechanic, ServiceRequest, Settings, Dispute] = models;
const HERE = [33.72, 73.04];
const PASSWORD = 'password123';
const HOUR = 3600_000;

describe('Job rules', () => {
  const t = {}; const ids = {}; const mech = {};
  const call = (method, url, who, body) => {
    const r = request(app)[method](`/api${url}`);
    if (who) r.set({ Authorization: `Bearer ${t[who]}` });
    return body ? r.send(body) : r;
  };
  const photo = (who = 'zain') => `/uploads/jobs/${storage.ownerTag(ids[who])}-a.jpg`;
  const seen = async (id, who = 'customer') => (await call('get', `/services/${id}/status`, who)).body.serviceRequest;
  const step = (id, status, extra = {}, who = 'zain') => call('put', `/mechanics/jobs/${id}/status`, who, { status, ...extra });
  const booked = async (extra = {}, status = 'accepted') => ServiceRequest.create({
    customer: ids.customer, mechanic: mech.zain._id, status, serviceType: 'repair', problem: 'brakes', vehicle: { make: 'Suzuki', model: 'Mehran', year: 2015 },
    issue: 'Brakes - needs help', location: { type: 'Point', coordinates: HERE, address: 'F-7, Islamabad' }, pricing: { customerOffer: 2000, finalPrice: 2000, mechanicPrice: 2000 }, ...extra
  });
  const finish = async (id) => {
    await step(id, 'on_the_way'); await step(id, 'arrived');
    expect((await step(id, 'in_progress', { code: (await seen(id)).startCode })).status).toBe(200);
    return step(id, 'completed');
  };
  const extra = (id, body = {}, who = 'zain') => call('post', `/job-rules/jobs/${id}/extras`, who, { label: 'New brake pads', amount: 1500, photo: photo(), ...body });
  const answer = (id, extraId, approve, who = 'customer') => call('post', `/job-rules/jobs/${id}/extras/${extraId}/answer`, who, { approve });
  const cancel = (id, who = 'customer') => call('put', `/services/${id}/cancel`, who, {});
  const ask = () => call('post', '/services/request', 'customer', {
    serviceType: 'repair', problem: 'other', vehicle: { make: 'Suzuki', model: 'Mehran', year: 2015 }, issue: 'Something needs fixing', location: { coordinates: HERE, address: 'F-7, Islamabad' }, pricing: { customerOffer: 1500 }
  });
  const claim = (id, body = {}, who = 'customer') => call('post', `/job-rules/jobs/${id}/guarantee`, who, { details: 'The brakes are squeaking again', ...body });
  const done = (more = {}) => booked({ payment: { status: 'paid', method: 'cash', amount: 2000 }, guarantee: { until: new Date(Date.now() + 24 * HOUR) }, completionTime: new Date(), ...more }, 'completed');

  beforeAll(async () => {
    if (mongoose.connection.readyState !== 1) await new Promise((r, j) => { mongoose.connection.once('connected', r); mongoose.connection.once('error', j); });
    if (!/test/i.test(mongoose.connection.name)) throw new Error('Refusing to run against a real database');
    await Promise.all(models.map((m) => m.deleteMany({})));
    await Promise.all(models.map((m) => m.init()));
    const make = async (key, role, n) => {
      const user = await User.create({ name: `${key} Person`, email: `${n}@rules.test`, password: PASSWORD, phone: `+92300765477${n}`, role, phoneVerified: true, location: { type: 'Point', coordinates: HERE } });
      ids[key] = user._id;
      if (role === 'mechanic') mech[key] = await Mechanic.create({ user: user._id, licenseNumber: `JR-${n}`, specialties: ['Engine'], experience: 5, hourlyRate: 500, minPrice: 500, verificationStatus: 'approved', isVerified: true });
      t[key] = (await request(app).post('/api/auth/login').send({ email: `${n}@rules.test`, password: PASSWORD })).body.token;
    };
    await make('admin', 'admin', 1); await make('customer', 'customer', 2); await make('other', 'customer', 3); await make('zain', 'mechanic', 4); await make('bilal', 'mechanic', 5);
  });
  beforeEach(async () => {
    await Promise.all([ServiceRequest, Dispute, Settings].map((m) => m.deleteMany({})));
    await User.updateMany({}, { $unset: { bookingPause: 1 } });
    Settings.clearCache();
  });
  afterAll(async () => {
    if (/test/i.test(mongoose.connection.name)) await Promise.all(models.map((m) => m.deleteMany({})));
    Settings.clearCache();
    await mongoose.connection.close();
  });

  test('work starts only with the customer’s code, which the mechanic is never sent', async () => {
    const job = await booked();
    const { startCode } = await seen(job._id);
    expect(startCode).toMatch(/^\d{4}$/);
    expect((await seen(job._id)).startCode).toBe(startCode); // stays the same
    const forMechanic = [await call('get', `/services/${job._id}/status`, 'zain'), await call('get', '/mechanics/active-job', 'zain'), await call('get', `/mechanics/jobs/${job._id}`, 'zain'), await step(job._id, 'on_the_way'), await step(job._id, 'arrived')];
    forMechanic.forEach((r) => { expect(r.status).toBe(200); expect(JSON.stringify(r.body)).not.toMatch(/startCode/); });
    expect((await step(job._id, 'in_progress')).body.message).toMatch(/4-digit start code/);
    const wrong = startCode === '1111' ? '2222' : '1111';
    expect((await step(job._id, 'in_progress', { code: wrong })).body.message).toMatch(/isn’t right/);
    expect((await call('put', `/services/${job._id}/update-status`, 'zain', { status: 'in_progress', code: wrong })).status).toBe(400); // the older route has the same rule
    expect((await step(job._id, 'in_progress', { code: startCode })).body.job.status).toBe('in_progress');
    expect((await seen(job._id)).startCode).toBeUndefined();
  });

  test('guessing the code is stopped after five tries, also when sent all at once', async () => {
    const job = await booked({}, 'arrived');
    const { startCode } = await seen(job._id);
    const wrong = startCode === '1111' ? '2222' : '1111';
    const tries = await Promise.all(Array.from({ length: 12 }, () => step(job._id, 'in_progress', { code: wrong })));
    expect(tries.filter((r) => /isn’t right/.test(r.body.message)).length).toBeLessThanOrEqual(5);
    expect((await step(job._id, 'in_progress', { code: startCode })).body.message).toMatch(/Wait 10 minutes/);
    await ServiceRequest.updateOne({ _id: job._id }, { $set: { startCodeLockedUntil: new Date(Date.now() - 1000), startCodeFails: 0 } });
    expect((await step(job._id, 'in_progress', { code: startCode })).status).toBe(200);
  });

  test('an extra cost is added once, and only if the customer says yes', async () => {
    const job = await booked({}, 'in_progress');
    const [first] = (await extra(job._id)).body.extras;
    expect((await extra(job._id)).status).toBe(409); // one question at a time
    expect((await step(job._id, 'completed')).body.message).toMatch(/hasn’t answered/);
    expect((await answer(job._id, first._id, true, 'other')).status).toBe(409);
    expect((await answer(job._id, first._id, true, 'zain')).status).toBe(403);
    const taps = await Promise.all([1, 2, 3].map(() => answer(job._id, first._id, true)));
    expect(taps.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    const second = (await extra(job._id, { label: 'Brake fluid', amount: 800 })).body.extras[1];
    await answer(job._id, second._id, false);
    const third = (await extra(job._id, { label: 'Typed by mistake', amount: 9000 })).body.extras[2];
    expect((await call('delete', `/job-rules/jobs/${job._id}/extras/${third._id}`, 'zain')).status).toBe(200);
    expect((await call('delete', `/job-rules/jobs/${job._id}/extras/${first._id}`, 'zain')).status).toBe(409); // answered
    const before = (await Mechanic.findById(mech.zain._id)).earnings.total;
    expect((await step(job._id, 'completed')).body.job.pricing.finalPrice).toBe(3500);
    expect((await Mechanic.findById(mech.zain._id)).earnings.total - before).toBe(3500);
    const receipt = jobReceipt(await ServiceRequest.findById(job._id).lean());
    expect([receipt.lines, receipt.total]).toEqual([[['Brakes - needs help', '', 2000], ['New brake pads', '', 1500]], 3500]);
  });

  test('the mechanic can’t raise the price alone, or ask without a photo or away from the car', async () => {
    const job = await booked({}, 'in_progress');
    expect((await step(job._id, 'completed', { finalPrice: 9000 })).status).toBe(400);
    expect((await call('put', `/services/${job._id}/update-status`, 'zain', { status: 'completed', finalPrice: 9000 })).status).toBe(400);
    expect((await extra(job._id, { photo: undefined })).status).toBe(400);
    expect((await extra(job._id, { photo: photo('bilal') })).status).toBe(400);
    expect((await extra(job._id, { amount: -500 })).status).toBe(400);
    expect((await extra(job._id, {}, 'bilal')).status).not.toBe(201);
    expect((await ServiceRequest.findById(job._id)).pricing.finalPrice).toBe(2000);
    const early = await booked({}, 'on_the_way');
    expect((await extra(early._id)).status).toBe(400);
  });

  test('extra costs don’t teach the area’s price model', async () => {
    const areaPrices = require('../services/areaPrices');
    const learn = async (more) => {
      await ServiceRequest.deleteMany({});
      await ServiceRequest.insertMany(Array.from({ length: 20 }, () => ({ customer: new mongoose.Types.ObjectId(), mechanic: new mongoose.Types.ObjectId(), status: 'completed', serviceType: 'repair', problem: 'brakes', vehicle: { make: 'A', model: 'B', year: 2015 }, issue: 'Brakes - needs help', location: { type: 'Point', coordinates: HERE }, pricing: { customerOffer: 2500, finalPrice: 2500 }, ...more })));
      await areaPrices.train();
      return (await areaPrices.estimate({ job: 'brakes', at: HERE, when: new Date() })).fair;
    };
    const plain = await learn({});
    expect(await learn({ pricing: { customerOffer: 2500, finalPrice: 8500 }, extras: [{ label: 'Discs', amount: 6000, status: 'approved' }] })).toBe(plain);
  });

  test('which cancellations count as late', () => {
    const now = Date.now();
    const late = (by, job) => rules.isLateCancel(job, by, now);
    expect(late('customer', { status: 'accepted' })).toBe(false); // the mechanic hasn't left
    expect(late('customer', { status: 'on_the_way', leftAt: new Date(now - 10 * 60_000) })).toBe(true);
    expect(late('customer', { status: 'on_the_way', leftAt: new Date(now - 2 * HOUR) })).toBe(false); // took too long
    expect(late('customer', { status: 'arrived' })).toBe(true);
    expect(late('mechanic', { status: 'assigned' })).toBe(false); // never said yes
    expect(late('mechanic', { status: 'accepted' })).toBe(true);
    expect(late('mechanic', { status: 'accepted', isScheduled: true, scheduleDate: new Date(now + 24 * HOUR) })).toBe(false);
    expect(late('mechanic', { status: 'arrived', actualArrival: new Date(now - 5 * 60_000) })).toBe(true);
    expect(late('mechanic', { status: 'arrived', actualArrival: new Date(now - 20 * 60_000) })).toBe(false); // nobody came
    expect(late('admin', { status: 'arrived' })).toBe(false);
  });

  test('a customer’s third late cancellation pauses booking for a day; an admin can end it', async () => {
    const lateJob = () => booked({ leftAt: new Date() }, 'on_the_way');
    const first = await lateJob();
    expect((await seen(first._id)).cancelling).toEqual({ late: true, count: 0, limit: 3, fee: 200 });
    expect((await cancel(first._id)).body.warning).toMatch(/^That’s 1 late cancellation in 30 days/);
    expect((await cancel((await booked())._id)).body.warning).toBe(''); // in good time
    await cancel((await lateJob())._id);
    expect((await ask()).status).toBe(201);
    await ServiceRequest.deleteMany({ status: 'pending' });
    expect((await cancel((await lateJob())._id)).body.warning).toMatch(/3 times.*until/);
    const refused = await ask();
    expect([refused.status, !!refused.body.pausedUntil]).toEqual([403, true]);
    expect((await call('get', '/job-rules/pause', 'customer')).body.message).toMatch(/can’t book a mechanic until/);
    const { paused } = (await call('get', '/job-rules/pauses', 'admin')).body;
    expect(paused.map((p) => p.name)).toEqual(['customer Person']);
    expect((await call('get', '/job-rules/pauses', 'customer')).status).toBe(403);
    expect((await call('delete', `/job-rules/pauses/${ids.customer}`, 'customer')).status).toBe(403);
    expect((await call('delete', `/job-rules/pauses/${ids.customer}`, 'admin')).status).toBe(200);
    expect((await ask()).status).toBe(201);
    await new Promise((r) => setTimeout(r, 5));
    expect((await cancel((await lateJob())._id)).body.warning).toMatch(/^That’s 1 late/); // counting starts again
  });

  test('a paused mechanic gets no requests and can’t offer; turning pauses off lifts it', async () => {
    const { findNearbyMechanics } = require('../utils/jobDispatch');
    const near = async () => (await findNearbyMechanics(HERE)).map((m) => String(m._id));
    await Mechanic.updateMany({}, { $set: { 'availability.isAvailable': true } });
    for (let i = 0; i < 3; i += 1) await cancel((await booked())._id, 'zain');
    expect(await near()).toEqual([String(mech.bilal._id)]);
    const open = (await ask()).body.serviceRequest;
    expect((await call('post', `/mechanics/jobs/${open._id}/bid`, 'zain', { amount: 1500 })).status).toBe(403);
    expect((await call('post', `/mechanics/jobs/${open._id}/bid`, 'bilal', { amount: 1500 })).status).toBe(200);
    expect((await call('put', '/admin/settings', 'admin', { cancelLimit: 0 })).status).toBe(200);
    Settings.clearCache();
    expect(await near()).toHaveLength(2);
    expect((await call('post', `/mechanics/jobs/${open._id}/bid`, 'zain', { amount: 1500 })).status).toBe(200);
  });

  test('a repair is covered for a week; a jump start or a tow isn’t', async () => {
    const covered = async (more) => { const job = await booked(more); await finish(job._id); return (await ServiceRequest.findById(job._id)).guarantee?.until; };
    expect(((await covered()) - Date.now()) / (24 * HOUR)).toBeCloseTo(7, 1);
    expect(await covered({ problem: 'battery' })).toBeUndefined();
    expect(await covered({ serviceType: 'tow', problem: 'tow' })).toBeUndefined();
    await Settings.updateOne({ key: 'platform' }, { $set: { guaranteeDays: 0 } });
    Settings.clearCache();
    expect(await covered()).toBeUndefined();
  });

  test('a free repair: asked for once, done by the same mechanic, nothing to pay', async () => {
    const job = await done();
    expect((await claim(job._id, {}, 'other')).status).toBe(404);
    expect((await claim(job._id, { location: { coordinates: [31.52, 74.35] } })).body.message).toMatch(/50 km/);
    const asks = await Promise.all([claim(job._id), claim(job._id)]);
    expect(asks.map((r) => r.status).sort()).toEqual([201, 400]);
    expect((await call('get', '/job-rules/guarantees', 'bilal')).body.guarantees).toEqual([]);
    expect((await call('post', `/job-rules/guarantees/${job._id}/start`, 'bilal')).status).toBe(404);
    const [waiting] = (await call('get', '/job-rules/guarantees', 'zain')).body.guarantees;
    expect(waiting.guarantee.claim.details).toMatch(/squeaking/);

    // Cancelled by the mechanic: the customer is still owed the visit.
    const gone = (await call('post', `/job-rules/guarantees/${job._id}/start`, 'zain')).body.job;
    await cancel(gone._id, 'zain');
    expect((await seen(job._id)).guarantee.claim.status).toBe('open');

    const visit = (await call('post', `/job-rules/guarantees/${job._id}/start`, 'zain')).body.job;
    expect((await call('post', `/job-rules/guarantees/${job._id}/start`, 'zain')).status).toBe(409);
    const before = await Mechanic.findById(mech.zain._id);
    expect((await finish(visit._id)).status).toBe(200);
    const after = await seen(visit._id);
    expect([after.payment.status, after.payment.amount, after.guarantee?.until]).toEqual(['paid', 0, undefined]);
    expect((await seen(job._id)).guarantee.claim.status).toBe('done');
    const now = await Mechanic.findById(mech.zain._id);
    expect([now.completedJobs, now.earnings.total]).toEqual([before.completedJobs, before.earnings.total]); // not a way to look busier
  });

  test('no free repair for an unpaid or old job', async () => {
    expect((await claim((await done({ payment: { status: 'pending' } }))._id)).body.message).toMatch(/Pay for the job/);
    expect((await claim((await done({ guarantee: { until: new Date(Date.now() - 1000) } }))._id)).body.message).toMatch(/has ended/);
    expect((await claim((await done({ payment: { status: 'refunded' } }))._id)).status).toBe(400);
  });

  test('a free repair the mechanic refuses or ignores goes to an admin, once', async () => {
    const refused = await done();
    await claim(refused._id);
    expect((await call('post', `/job-rules/guarantees/${refused._id}/decline`, 'zain', { reason: '' })).status).toBe(400);
    expect((await call('post', `/job-rules/guarantees/${refused._id}/decline`, 'zain', { reason: 'I am out of the city' })).status).toBe(200);
    const ignored = await done();
    await claim(ignored._id);
    expect(await rules.escalateGuarantees()).toBe(0);
    expect(await rules.escalateGuarantees(Date.now() + 49 * HOUR)).toBe(1);
    expect(await rules.escalateGuarantees(Date.now() + 49 * HOUR)).toBe(0);
    const { disputes } = (await call('get', '/disputes?status=open', 'admin')).body;
    expect(disputes).toHaveLength(2);
    expect(disputes.map((d) => d.details).join(' ')).toMatch(/out of the city/);
  });
});
