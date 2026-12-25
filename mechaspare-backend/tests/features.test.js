// Set prices, fitting with an order, tows, job photos, tips, receipts, kilometre
// reminders, back-in-stock alerts, exports and backups with photos.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/mechaspare-test';
process.env.PORT = '0';

const fs = require('fs');
const path = require('path');
const request = require('supertest');
const mongoose = require('mongoose');
const { app } = require('../server');
const storage = require('../services/storage');
const payments = require('../services/payments');
const { balanceFor } = require('../utils/payouts');
const { sendDue } = require('../utils/stockAlerts');
const { dateForKm } = require('../utils/carReminders');

const load = (n) => require(`../models/${n}`);
const [User, Mechanic, ServiceRequest, Order, SparePart, Settings, Payment, Reminder, CarMileage, StockAlert] =
  ['User', 'Mechanic', 'ServiceRequest', 'Order', 'SparePart', 'Settings', 'Payment', 'Reminder', 'CarMileage', 'StockAlert'].map(load);
const models = [User, Mechanic, ServiceRequest, Order, SparePart, Settings, Payment, Reminder, CarMileage, StockAlert];
const PASSWORD = 'password123';
const HERE = [33.72, 73.04];
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]);
const saved = [];

describe('New features', () => {
  const t = {}; const mech = {}; let part;
  const call = (method, url, who, body) => {
    const r = request(app)[method](`/api${url}`);
    if (who) r.set({ Authorization: `Bearer ${t[who]}` });
    return body ? r.send(body) : r;
  };
  const ask = (extra = {}) => call('post', '/services/request', 'customer', {
    serviceType: 'repair', vehicle: { make: 'Suzuki', model: 'Mehran', year: 2015 }, issue: 'Something needs fixing',
    location: { coordinates: HERE, address: 'F-7, Islamabad' }, pricing: { customerOffer: 1500 }, ...extra
  });
  const move = async (id, steps, who = 'zain') => {
    const code = steps.includes('in_progress') ? (await call('get', `/services/${id}/status`, 'customer')).body.serviceRequest.startCode : undefined;
    for (const status of steps) expect((await call('put', `/mechanics/jobs/${id}/status`, who, { status, code })).status).toBe(200);
  };
  const DONE = ['on_the_way', 'arrived', 'in_progress', 'completed'];
  const upload = async (kind, who) => {
    const res = await call('post', `/uploads/${kind}`, who).attach('file', JPG, 'p.jpg');
    expect(res.status).toBe(201);
    saved.push(res.body.url);
    return res.body.url;
  };
  const shippingAddress = { fullName: 'Customer Person', phone: '03001234567', addressLine1: 'House 1', city: 'Islamabad', province: 'Punjab' };
  const jobs = () => ServiceRequest.deleteMany({});

  beforeAll(async () => {
    if (mongoose.connection.readyState !== 1) await new Promise((r, j) => { mongoose.connection.once('connected', r); mongoose.connection.once('error', j); });
    if (!/test/i.test(mongoose.connection.name)) throw new Error('Refusing to run against a real database');
    await Promise.all(models.map((m) => m.deleteMany({})));
    await Promise.all(models.map((m) => m.init()));
    Settings.clearCache();
    const make = async (name, role, n, specialties) => {
      const user = await User.create({ name, email: `${n}@features.test`, password: PASSWORD, phone: `+92300765455${n}`, role, phoneVerified: true, location: { type: 'Point', coordinates: HERE } });
      if (specialties) mech[n] = await Mechanic.create({ user: user._id, licenseNumber: `LIC-${n}00`, specialties, experience: 5, hourlyRate: 500, minPrice: 500, verificationStatus: 'approved', isVerified: true });
      return (await request(app).post('/api/auth/login').send({ email: `${n}@features.test`, password: PASSWORD })).body.token;
    };
    t.admin = await make('Admin Person', 'admin', 1);
    t.customer = await make('Customer Person', 'customer', 2);
    t.other = await make('Other Person', 'customer', 3);
    t.zain = await make('Zain Ahmed', 'mechanic', 4, ['Engine', 'General']);
    t.bilal = await make('Bilal Khan', 'mechanic', 5, ['Towing']);
    part = await SparePart.create({ name: 'Brake pads', partNumber: 'FT-1', category: 'Brakes', brand: 'Bosch', price: 1000, stock: 10, description: 'Front pads', company: 'Bosch' });
  });
  afterEach(jobs);
  afterAll(async () => {
    saved.forEach((u) => fs.rmSync(path.join(__dirname, '..', u), { force: true }));
    if (/test/i.test(mongoose.connection.name)) await Promise.all(models.map((m) => m.deleteMany({})));
    Settings.clearCache();
    await mongoose.connection.close();
  });

  test('a set-price job is booked by the first mechanic, with no bargaining', async () => {
    const prices = (await call('get', '/settings/public')).body;
    expect(prices.fixedJobs).toHaveLength(4);
    const oil = prices.fixedJobs.find((j) => j.id === 'oil_change');
    const stale = await ask({ fixedJob: 'oil_change', pricing: { customerOffer: oil.price - 100 } });
    expect(stale.status).toBe(409);
    const { serviceRequest: job } = (await ask({ fixedJob: 'oil_change', pricing: { customerOffer: oil.price } })).body;
    expect(job.serviceType).toBe('maintenance');
    expect((await call('put', `/services/${job._id}/offer`, 'customer', { amount: 2000 })).status).toBe(400);
    expect((await call('post', `/mechanics/jobs/${job._id}/bid`, 'zain', { amount: oil.price + 100 })).status).toBe(400);
    const took = await call('post', `/mechanics/jobs/${job._id}/bid`, 'zain', { amount: oil.price });
    expect(took.body.booked).toBe(true);
    const now = (await call('get', `/services/${job._id}/status`, 'customer')).body.serviceRequest;
    expect([now.status, now.pricing.finalPrice]).toEqual(['accepted', oil.price]);
  });

  test('a price of zero takes the job off the list; bad prices are refused', async () => {
    expect((await call('put', '/admin/settings', 'admin', { priceCheckup: -5 })).status).toBe(400);
    await call('put', '/admin/settings', 'admin', { priceCheckup: 0 });
    expect((await call('get', '/settings/public')).body.fixedJobs.map((j) => j.id)).not.toContain('checkup');
    expect((await ask({ fixedJob: 'checkup', pricing: { customerOffer: 0 } })).status).toBe(400);
    await call('put', '/admin/settings', 'admin', { priceCheckup: 1500 });
  });

  test('settings saved before these prices existed still get the usual ones', async () => {
    await Settings.collection.updateOne({ key: 'platform' }, { $unset: { priceFitting: 1, towBase: 1 } });
    Settings.clearCache();
    const p = (await call('get', '/settings/public')).body;
    expect([p.fittingPrice, p.tow.base]).toEqual([1500, 3000]);
  });

  test('a tow only reaches mechanics with a tow truck, who don’t see repairs', async () => {
    expect((await ask({ serviceType: 'tow' })).status).toBe(400);
    // Dearer at night, so the test asks what a fair price is now.
    const { fair: price } = (await request(app).get('/api/area-prices/estimate').query({ job: 'tow', lat: 33.72, lng: 73.04, toLat: 33.6, toLng: 73.04 })).body.range;
    const { serviceRequest: tow } = (await ask({ serviceType: 'tow', pricing: { customerOffer: price }, tow: { destination: { coordinates: [33.6, 73.04], address: 'Rawalpindi' } } })).body;
    expect(tow.tow.km).toBeGreaterThan(13);
    const seen = async (who) => (await call('get', '/mechanics/available-jobs?maxDistance=25', who)).body.jobs;
    expect(await seen('zain')).toHaveLength(0);
    expect((await seen('bilal'))[0].tow.address).toBe('Rawalpindi');
    expect((await call('post', `/mechanics/jobs/${tow._id}/bid`, 'zain', { amount: price })).status).toBe(403);
    expect((await call('post', `/mechanics/jobs/${tow._id}/bid`, 'bilal', { amount: price + 50 })).status).toBe(200);
    await jobs();
    await ask();
    expect(await seen('bilal')).toHaveLength(0);
    expect(await seen('zain')).toHaveLength(1);
  });

  test('fitting is booked with the order and starts once the parts arrive', async () => {
    const items = [{ part: part._id, quantity: 2 }];
    const fittingDetails = { vehicle: { make: 'Toyota', model: 'Corolla', year: 2018 }, location: { coordinates: HERE, address: 'F-7' }, price: 1500 };
    const buy = (details) => call('post', '/orders', 'customer', { items, shippingAddress, fitting: true, fittingDetails: details });
    expect((await buy({ ...fittingDetails, price: 1 })).status).toBe(409);
    expect((await buy({ ...fittingDetails, vehicle: { make: 'Toyota' } })).status).toBe(400);
    expect((await SparePart.findById(part._id)).stock).toBe(10);
    const { order } = (await buy(fittingDetails)).body;
    const start = (who = 'customer') => call('post', `/orders/${order._id}/fitting`, who, {});
    expect((await start()).status).toBe(400);
    for (const status of ['processing', 'shipped', 'delivered']) await call('put', `/admin/orders/${order._id}/status`, 'admin', { status });
    expect((await start('other')).status).toBe(404);
    const { serviceRequest: job } = (await start()).body;
    expect([job.fixedJob, job.pricing.customerOffer, job.vehicle.model]).toEqual(['fitting', 1500, 'Corolla']);
    expect((await start()).status).toBe(400); // already asked
    await call('put', `/services/${job._id}/cancel`, 'customer', {});
    expect((await start()).status).toBe(201); // can be asked again
  });

  test('before and after photos: only the mechanic’s own uploads, and kept once the job is done', async () => {
    const { serviceRequest: job } = (await ask({ fixedJob: 'jump_start', pricing: { customerOffer: 1200 } })).body;
    await call('post', `/mechanics/jobs/${job._id}/bid`, 'zain', { amount: 1200 });
    const set = (body, who = 'zain') => call('put', `/mechanics/jobs/${job._id}/photos`, who, body);
    const mine = await upload('job-photo', 'zain');
    const theirs = await upload('job-photo', 'bilal');
    expect((await set({ before: [mine] })).status).toBe(400); // not there yet
    await move(job._id, ['on_the_way', 'arrived']);
    expect((await set({ before: [theirs] })).status).toBe(400);
    expect((await set({ before: ['/uploads/jobs/../requests/x.jpg'] })).status).toBe(400);
    expect((await set({ before: [theirs] }, 'bilal')).status).toBe(404); // not their job
    expect((await set({ before: [mine] })).body.photos.before).toEqual([mine]);
    expect((await set({ after: [mine] })).status).toBe(400);
    await move(job._id, ['in_progress', 'completed']);
    const after = await upload('job-photo', 'zain');
    expect((await set({ after: [after] })).status).toBe(200);
    expect((await set({ after: [] })).status).toBe(400);
    expect((await set({ before: [] })).status).toBe(400);
    expect((await call('get', `/services/${job._id}/status`, 'customer')).body.serviceRequest.photos.after).toEqual([after]);
    expect((await call('post', '/uploads/job-photo', 'customer').attach('file', JPG, 'p.jpg')).status).toBe(403);
  });

  test('past work shows on the mechanic’s public profile, without contact details', async () => {
    for (let i = 0; i < 8; i += 1) expect((await call('post', '/mechanics/portfolio', 'zain', { url: await upload('work-photo', 'zain'), caption: `Job ${i}` })).status).toBe(201);
    expect((await call('post', '/mechanics/portfolio', 'zain', { url: await upload('work-photo', 'zain') })).status).toBe(400);
    const seen = await call('get', `/mechanics/${mech[4]._id}/public`, 'customer');
    expect(seen.body.mechanic.portfolio).toHaveLength(8);
    expect(JSON.stringify(seen.body)).not.toMatch(/features\.test|\+92|LIC-/);
    const [first, second] = seen.body.mechanic.portfolio;
    expect((await call('delete', `/mechanics/portfolio/${first._id}`, 'zain')).body.portfolio).toHaveLength(7);
    expect((await call('delete', `/admin/mechanics/${mech[4]._id}/portfolio/${second._id}`, 'admin')).status).toBe(200);
    expect(fs.existsSync(path.join(__dirname, '..', first.url))).toBe(false);
  });

  test('a tip is all the mechanic’s: no fee, and it shows on the statement', async () => {
    await call('put', '/admin/settings', 'admin', { commissionPercent: 10 });
    const run = async () => {
      const { serviceRequest: job } = (await ask({ fixedJob: 'jump_start', pricing: { customerOffer: 1200 } })).body;
      await call('post', `/mechanics/jobs/${job._id}/bid`, 'zain', { amount: 1200 });
      await move(job._id, DONE);
      return job;
    };
    const start = (await Mechanic.findById(mech[4]._id)).earnings;
    const cash = await run();
    expect((await call('post', '/payments/confirm-payment', 'customer', { serviceRequestId: cash._id, method: 'cash', amount: 1200, tip: -5 })).status).toBe(400);
    const paid = await call('post', '/payments/confirm-payment', 'customer', { serviceRequestId: cash._id, method: 'cash', amount: 1200, tip: 200 });
    expect([paid.body.payment.amount, paid.body.payment.tip]).toEqual([1200, 200]);

    const online = await run();
    const p = await Payment.create({ user: online.customer._id || online.customer, kind: 'service', ref: online._id, provider: 'sandbox', amount: 1300, tip: 100, reference: 'TIP-1', status: 'pending' });
    await payments.settle({ reference: p.reference, paid: true, amount: 1300 });
    const doc = await ServiceRequest.findById(online._id);
    expect([doc.payment.amount, doc.payment.tip]).toEqual([1200, 100]);
    const balance = await balanceFor(mech[4]._id);
    expect([balance.received, balance.fee, balance.available]).toEqual([1300, 120, 1060]); // also the fee on the job paid in cash
    const end = (await Mechanic.findById(mech[4]._id)).earnings;
    expect([end.total - start.total, end.paid - start.paid]).toEqual([2700, 2700]);
    const { totals } = (await call('get', '/mechanics/statement', 'zain')).body;
    expect(totals).toMatchObject({ jobs: 2, price: 2400, fee: 240, tip: 300, earned: 2460 });

    const csv = await call('get', '/admin/export/earnings', 'admin');
    expect(csv.text).toMatch(/"Total","2 jobs".*"2400","300","0","240","2460"/);
    expect((await call('get', '/admin/export/earnings', 'zain')).status).toBe(403);

    // Receipts: for the people involved only, as a real PDF, through a link that can't be used to sign in.
    const link = await call('post', '/receipts', 'customer', { kind: 'job', ref: cash._id });
    expect((await call('post', '/receipts', 'other', { kind: 'job', ref: cash._id })).status).toBe(404);
    const pdf = await request(app).get(`/api${link.body.path}`).buffer().parse((res, cb) => { const c = []; res.on('data', (d) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); });
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.body.subarray(0, 5).toString()).toBe('%PDF-');
    const token = link.body.path.split('/').pop();
    expect((await request(app).get('/api/users/profile').set({ Authorization: `Bearer ${token}` })).status).toBe(401);
    expect((await request(app).get(`/api/receipts/${t.customer}`)).status).toBe(404);
    await call('put', '/admin/settings', 'admin', { commissionPercent: 0 });
  });

  test('orders export: right totals, and nothing Excel would run as a formula', async () => {
    await Order.deleteMany({});
    const buy = (fullName) => call('post', '/orders', 'customer', { items: [{ part: part._id, quantity: 1 }], shippingAddress: { ...shippingAddress, fullName } });
    const { order } = (await buy('=HYPERLINK("x")')).body;
    const cancelled = (await buy('Someone')).body.order;
    await call('put', `/admin/orders/${cancelled._id}/status`, 'admin', { status: 'cancelled' });
    const csv = (await call('get', '/admin/export/orders', 'admin')).text;
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toMatch(/"Total","1 orders[^\n]*"1000","500","0","1500"/);
    expect((await call('get', '/admin/export/orders?from=2026-02-01&to=2026-01-01', 'admin')).status).toBe(400);
    expect((await call('post', '/receipts', 'customer', { kind: 'order', ref: order._id })).status).toBe(200);
    expect((await call('post', '/receipts', 'other', { kind: 'order', ref: order._id })).status).toBe(404);
  });

  test('kilometre reminders follow the meter', async () => {
    const vehicle = 'Suzuki Mehran 2015';
    const remind = (dueKm) => call('post', '/garage/reminders', 'customer', { vehicle, title: 'Oil change', dueKm });
    expect((await remind(45000)).status).toBe(400); // needs a reading first
    await call('put', '/garage/mileage', 'customer', { vehicle, km: 42000 });
    expect((await remind(41000)).status).toBe(400);
    const { reminder } = (await remind(45000)).body;
    expect(Math.round((new Date(reminder.dueDate) - Date.now()) / 86400_000)).toBe(90); // 3,000 km at 1,000 a month
    const later = await call('put', '/garage/mileage', 'customer', { vehicle, km: 45010 });
    expect(later.body.reminders[0].sentAt).toBeTruthy();
    const day = 86400_000;
    const fast = dateForKm([{ km: 0, at: new Date(0) }, { km: 2000, at: new Date(20 * day) }], 3000);
    expect(fast.getTime() / day).toBe(30); // 100 km a day
  });

  test('back-in-stock: one message, only once the part can be bought', async () => {
    const url = `/spare-parts/${part._id}/alert`;
    expect((await call('post', url, 'customer', {})).status).toBe(400);
    await SparePart.updateOne({ _id: part._id }, { stock: 0 });
    await Promise.all([1, 2].map(() => call('post', url, 'customer', {})));
    expect(await StockAlert.countDocuments()).toBe(1);
    expect((await call('get', url, 'customer')).body.on).toBe(true);
    expect(await sendDue()).toBe(0);
    await call('patch', `/admin/spare-parts/${part._id}`, 'admin', { stock: 4 });
    for (let i = 0; i < 40 && await StockAlert.countDocuments(); i += 1) await new Promise((r) => setTimeout(r, 50));
    expect(await StockAlert.countDocuments()).toBe(0);
    expect(await sendDue()).toBe(0);
  });

  test('the parts sitemap lists parts on sale', async () => {
    const res = await request(app).get('/api/sitemap-parts.xml');
    expect(res.headers['content-type']).toMatch(/xml/);
    expect(res.text).toContain(`/spare-parts/${part._id}</loc>`);
  });

  test('the downloaded backup holds the photos, and they can be put back', async () => {
    const url = await upload('job-photo', 'zain');
    const key = `public/${url.replace('/uploads/', '')}`;
    const res = await call('post', '/admin/backups/download', 'admin', { password: PASSWORD }).buffer().parse((r, cb) => { const c = []; r.on('data', (d) => c.push(d)); r.on('end', () => cb(null, Buffer.concat(c))); });
    expect(res.status).toBe(200);
    const files = {};
    for (let at = 0; at < res.body.length && res.body[at];) {
      const text = (from, len) => res.body.subarray(at + from, at + from + len).toString().replace(/\0.*$/s, '');
      const size = parseInt(text(124, 12), 8);
      files[[text(345, 155), text(0, 100)].filter(Boolean).join('/')] = res.body.subarray(at + 512, at + 512 + size);
      at += 512 + Math.ceil(size / 512) * 512;
    }
    const name = Object.keys(files).find((f) => f.endsWith(`/files/${key}`));
    expect(files[name].equals(JPG)).toBe(true);
    expect(Object.keys(files).some((f) => f.endsWith('manifest.json'))).toBe(true);
    await storage.remove(key);
    await storage.putBack(key, files[name]);
    const { BACKUP_DIR } = require('../utils/backup');
    fs.rmSync(path.join(BACKUP_DIR, name.split('/')[0]), { recursive: true, force: true });
    expect(fs.existsSync(path.join(__dirname, '..', url))).toBe(true);
  });
});
