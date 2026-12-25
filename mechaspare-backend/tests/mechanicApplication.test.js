// Nobody is a mechanic until an admin has checked their documents and approved them.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/mechaspare-test';
process.env.PORT = '0';
process.env.REQUIRE_MECHANIC_DOCS = 'true';

const request = require('supertest');
const mongoose = require('mongoose');
const { app } = require('../server');
const User = require('../models/User');
const Mechanic = require('../models/Mechanic');
const ServiceRequest = require('../models/ServiceRequest');
const mailer = require('../services/mailer');
const storage = require('../services/storage');
const { syncMechanicRoles } = require('../utils/mechanicRole');

const PASSWORD = 'password123';
const DOCS = ['cnic_front', 'cnic_back', 'license', 'work_demo'];
const models = [User, Mechanic, ServiceRequest];
const as = (token) => ({ Authorization: `Bearer ${token}` });
const details = { cnicNumber: '61101-1234567-1', licenseNumber: 'isb-12345', specialties: ['Engine', 'Brakes'], experience: 4, minPrice: 900, workSummary: 'Replaced the brake pads on a 2015 Corolla' };

describe('Mechanic applications', () => {
  let admin; let person; let other; let applicationId;
  const signUp = async (n) => (await request(app).post('/api/auth/register').send({ name: `Person ${n}`, email: `p${n}@apply.test`, password: PASSWORD, phone: `+92300111222${n}`, role: 'mechanic' })).body;
  const login = (email, role) => request(app).post('/api/auth/login').send({ email, password: PASSWORD, role });
  const save = (token, changes = {}) => request(app).put('/api/mechanic-application').set(as(token)).send({ ...details, ...changes });
  const submit = (token) => request(app).post('/api/mechanic-application/submit').set(as(token));
  const addDoc = (who, type) => request(app).put(`/api/mechanic-docs/mine/${type}`).set(as(who.token)).send({ key: `private/documents/${who.user.id}-${type}.jpg` });
  const decide = (status, reason) => request(app).put(`/api/admin/mechanics/${applicationId}/verify`).set(as(admin)).send({ status, reason });
  const takeSelfie = async (who) => {
    await request(app).post('/api/mechanic-docs/selfie/prompt').set(as(who.token));
    expect((await request(app).post('/api/mechanic-docs/selfie').set(as(who.token)).send({ key: `private/documents/${who.user.id}-selfie.jpg` })).status).toBe(201);
  };
  const roleOf = async (who) => (await User.findById(who.user.id)).role;

  beforeAll(async () => {
    if (mongoose.connection.readyState !== 1) await new Promise((r, j) => { mongoose.connection.once('connected', r); mongoose.connection.once('error', j); });
    if (!/test/i.test(mongoose.connection.name)) throw new Error('Refusing to run against a real database');
    await Promise.all(models.map((m) => m.deleteMany({})));
    await Mechanic.syncIndexes();
    await User.create({ name: 'Admin', email: 'admin@apply.test', password: PASSWORD, phone: '+923009998877', role: 'admin' });
    admin = (await login('admin@apply.test', 'admin')).body.token;
    person = await signUp(1);
    other = await signUp(2);
  });
  afterAll(async () => {
    if (/test/i.test(mongoose.connection.name)) await Promise.all(models.map((m) => m.deleteMany({})));
    await mongoose.connection.close();
  });

  test('signing up as a mechanic only makes a customer', async () => {
    expect(person.user.role).toBe('customer');
    expect((await request(app).get('/api/mechanics/profile').set(as(person.token))).status).toBe(403);
    // One form for everyone: whatever an older app sends, the account decides.
    for (const role of [undefined, 'customer', 'mechanic']) expect((await login('p1@apply.test', role)).body.user.role).toBe('customer');
    expect((await login('p1@apply.test', 'admin')).status).toBe(401);
  });

  test('details are checked', async () => {
    expect((await save(person.token, { cnicNumber: '12345' })).body.errors[0].msg).toMatch(/13-digit/);
    expect((await save(person.token, { licenseNumber: 'PENDING-1' })).status).toBe(400);
    expect((await save(person.token, { specialties: [] })).status).toBe(400);
    expect((await save(person.token, { minPrice: 0 })).status).toBe(400);
    expect((await save(person.token, { workSummary: 'Brakes' })).body.errors[0].msg).toMatch(/Describe a repair/);
    expect((await submit(person.token)).status).toBe(400);
  });

  test('admins see who signed up to be a mechanic but hasn’t finished, without their ID numbers', async () => {
    const list = () => request(app).get('/api/admin/mechanics/unfinished').set(as(admin));
    const find = async () => (await list()).body.applications.find((a) => a._id === person.user.id);
    expect((await find()).missing).toEqual(['details', ...DOCS]);
    await save(person.token);
    expect((await find()).missing).toEqual(DOCS);
    const res = await list();
    expect(res.body.applications.filter((a) => a._id === person.user.id)).toHaveLength(1);
    expect(JSON.stringify(res.body)).not.toMatch(/6110112345671|ISB-12345/);
    const customer = (await request(app).post('/api/auth/register').send({ name: 'Just Driving', email: 'p9@apply.test', password: PASSWORD, phone: '+923001112229', role: 'customer' })).body;
    expect((await list()).body.applications.some((a) => a._id === customer.user.id)).toBe(false);
    expect((await request(app).get('/api/admin/mechanics/unfinished').set(as(person.token))).status).toBe(403);
  });

  test('an unfinished application is hidden from admins and can’t be approved', async () => {
    const saved = await save(person.token);
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ status: 'draft', details: { cnicNumber: '6110112345671', licenseNumber: 'ISB-12345' } });
    applicationId = String((await Mechanic.findOne({ user: person.user.id }))._id);
    const waiting = await request(app).get('/api/admin/mechanics?status=pending').set(as(admin));
    expect(waiting.body.mechanics).toHaveLength(0);
    expect((await decide('approved')).status).toBe(400);
    expect((await submit(person.token)).body.message).toMatch(/CNIC/);
  });

  test('a CNIC or licence can only be used once', async () => {
    expect((await save(other.token, { licenseNumber: 'LHR-99999' })).body.message).toMatch(/CNIC number/);
    expect((await save(other.token, { cnicNumber: '3520112345671' })).body.message).toMatch(/licence number/);
  });

  test('sending it needs every document and the work demo, and still gives no mechanic access', async () => {
    for (const type of DOCS) expect((await addDoc(person, type)).status).toBe(200);
    const mail = jest.spyOn(mailer, 'sendQuietly').mockResolvedValue(true);
    expect((await submit(person.token)).body.message).toMatch(/selfie/);
    await takeSelfie(person);
    const sent = await submit(person.token);
    expect(sent.body.status).toBe('pending');
    expect((await request(app).get('/api/admin/mechanics/unfinished').set(as(admin))).body.applications.some((a) => a._id === person.user.id)).toBe(false);
    // The admins hear about it, without the private numbers.
    for (let i = 0; i < 40 && !mail.mock.calls.length; i += 1) await new Promise((r) => setTimeout(r, 50));
    expect(mail.mock.calls.map(([m]) => m.to)).toEqual(['admin@apply.test']);
    expect(mail.mock.calls[0][0].html).toContain('Person 1');
    expect(mail.mock.calls[0][0].html).not.toMatch(/6110112345671|ISB-12345/);
    mail.mockRestore();
    expect((await submit(person.token)).status).toBe(409);
    expect((await save(person.token)).status).toBe(409);
    expect(await roleOf(person)).toBe('customer');
    expect((await request(app).get('/api/mechanics/available-jobs').set(as(person.token))).status).toBe(403);
    // Signing in while they wait still makes them a customer.
    const res = await login('p1@apply.test');
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('customer');
    const waiting = await request(app).get('/api/admin/mechanics?status=pending').set(as(admin));
    expect(waiting.body.mechanics[0].cnicNumber).toBe('6110112345671');
  });

  test('a work demo can be a photo or a video, and nothing else can be a video', async () => {
    const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(64)]);
    const heic = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypheic'), Buffer.alloc(64)]);
    const send = (kind, file, name) => request(app).post(`/api/uploads/${kind}`).set(as(other.token)).attach('file', file, name);
    const up = await send('work-demo', mp4, 'repair.mp4');
    expect(up.status).toBe(201);
    expect(up.body.key).toMatch(new RegExp(`^private/documents/${other.user.id}-.+\\.mp4$`));
    const read = (who) => request(app).get('/api/mechanic-docs/file').query({ key: up.body.key }).set(as(who));
    expect((await read(admin)).headers['content-type']).toBe('video/mp4');
    expect((await read(person.token)).status).toBe(403);
    expect((await send('work-demo', heic, 'photo.mp4')).status).toBe(400);
    expect((await send('mechanic-document', mp4, 'cnic.mp4')).status).toBe(400);
    expect((await send('work-demo', Buffer.alloc(20 * 1024 * 1024 + 1), 'big.mp4')).status).toBe(400);
    const put = await request(app).put('/api/mechanic-docs/mine/license').set(as(other.token)).send({ key: up.body.key });
    expect(put.status).toBe(400);
    storage.remove(up.body.key);
  });

  test('only an admin can approve, and only after checking each document', async () => {
    expect((await request(app).put(`/api/admin/mechanics/${applicationId}/verify`).set(as(person.token)).send({ status: 'approved' })).status).toBe(403);
    expect((await decide('approved')).status).toBe(400);
    expect(await roleOf(person)).toBe('customer');
  });

  test('turned down, corrected, sent again and approved', async () => {
    await decide('rejected', 'Licence photo is blurry');
    const mine = await request(app).get('/api/mechanic-application').set(as(person.token));
    expect(mine.body).toMatchObject({ status: 'rejected', reason: 'Licence photo is blurry' });
    await addDoc(person, 'license');
    expect((await Mechanic.findById(applicationId)).verificationStatus).toBe('rejected'); // not sent yet
    expect((await submit(person.token)).status).toBe(200);

    const { documents } = (await request(app).get(`/api/mechanic-docs/review/${applicationId}`).set(as(admin))).body;
    for (const d of documents.filter((x) => x.key)) await request(app).put(`/api/mechanic-docs/review/${applicationId}/${d._id}`).set(as(admin)).send({ status: 'approved' });
    expect((await addDoc(person, 'license')).status).toBe(409); // no swapping after it was checked

    expect((await decide('approved')).body.message).toMatch(/selfie/);
    const { selfie } = (await request(app).get(`/api/mechanic-docs/selfies/${applicationId}`).set(as(admin))).body;
    expect((await request(app).put(`/api/mechanic-docs/selfies/${applicationId}/${selfie._id}`).set(as(admin)).send({ status: 'approved' })).body.selfie.status).toBe('approved');

    // Not while they're waiting for help themselves.
    const open = await ServiceRequest.collection.insertOne({ customer: new mongoose.Types.ObjectId(person.user.id), status: 'pending' });
    expect((await decide('approved')).status).toBe(409);
    await ServiceRequest.collection.deleteOne({ _id: open.insertedId });

    expect((await decide('approved')).status).toBe(200);
    expect(await roleOf(person)).toBe('mechanic');
    expect((await login('p1@apply.test')).body.user.role).toBe('mechanic');
    expect((await login('p1@apply.test', 'customer')).body.user.role).toBe('mechanic');
    const profile = await request(app).get('/api/mechanics/profile').set(as(person.token));
    expect(profile.status).toBe(200);
    expect(profile.body.mechanic.cnicNumber).toBeUndefined();
    expect(profile.body.mechanic.availability.isAvailable).toBe(false);
  });

  test('an approved mechanic can’t change the checked licence', async () => {
    const res = await request(app).put('/api/mechanics/profile').set(as(person.token)).send({ licenseNumber: 'FAKE-0001' });
    expect(res.status).toBe(400);
  });

  test('turning down an approved mechanic takes the access away', async () => {
    const mail = jest.spyOn(mailer, 'sendQuietly').mockResolvedValue(true);
    await decide('rejected', 'Licence expired');
    expect(mail.mock.calls[0][0].subject).toMatch(/has been stopped/);
    mail.mockRestore();
    expect(await roleOf(person)).toBe('customer');
    expect((await request(app).get('/api/mechanics/profile').set(as(person.token))).status).toBe(403);
  });

  test('older accounts are put in the right role at startup', async () => {
    await User.updateOne({ _id: person.user.id }, { role: 'mechanic' }); // unapproved, from before this change
    await User.updateOne({ _id: other.user.id }, { role: 'mechanic' }); // no application at all
    await Mechanic.create({ user: other.user.id, licenseNumber: 'PENDING-1', experience: 0, hourlyRate: 0, minPrice: 0 });
    expect(await syncMechanicRoles()).toEqual({ toCustomer: 2, toMechanic: 0 });
    expect((await save(other.token, { cnicNumber: '3520112345671', licenseNumber: 'LHR-99999' })).body.status).toBe('draft'); // can finish it
    expect(await User.countDocuments({ role: 'admin' })).toBe(1);
  });
});
