// What makes MechaSpare work on Vercel: files sent in pieces, and jobs without timers.
process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI || 'mongodb://localhost:27018/mechaspare-test';
process.env.PORT = '0';
process.env.STORAGE_DRIVER = 'mongo';

const request = require('supertest');
const mongoose = require('mongoose');
const { app } = require('../server');
const { runDueJobs } = require('../utils/serverless');
const storage = require('../services/storage');
const User = require('../models/User');
const JobRun = require('../models/JobRun');
const UploadPart = require('../models/UploadPart');

const MB = 1024 * 1024;
const video = (size) => { const b = Buffer.alloc(size, 7); b.write('\0\0\0\x20ftypisom', 0, 'latin1'); return b; };

describe('Running on Vercel', () => {
  const tokens = {};
  const send = (who, { upload, part, parts }, buffer, kind = 'work-demo') => request(app).post(`/api/uploads/${kind}`)
    .query({ upload, part, parts }).set('Authorization', `Bearer ${tokens[who]}`).attach('file', buffer, 'demo.mp4');

  beforeAll(async () => {
    if (mongoose.connection.readyState !== 1) await new Promise((r, j) => { mongoose.connection.once('connected', r); mongoose.connection.once('error', j); });
    if (!/test/i.test(mongoose.connection.name)) throw new Error('Refusing to run against a real database');
    await Promise.all([User, JobRun, UploadPart].map((m) => m.deleteMany({})));
    await UploadPart.init();
    for (const [i, who] of ['ali', 'sara'].entries()) {
      await User.create({ name: who, email: `${who}@vercel.test`, password: 'password123', phone: `+92300111222${i}`, role: 'customer' });
      tokens[who] = (await request(app).post('/api/auth/login').send({ email: `${who}@vercel.test`, password: 'password123' })).body.token;
    }
  });
  afterAll(() => mongoose.disconnect());

  test('a video sent in pieces is stored whole', async () => {
    const file = video(7 * MB);
    const at = (part) => ({ upload: 'upload-one', part, parts: 3 });
    expect((await send('ali', at(0), file.subarray(0, 3 * MB))).status).toBe(202);
    expect((await send('ali', at(1), file.subarray(3 * MB, 6 * MB))).status).toBe(202);
    const done = await send('ali', at(2), file.subarray(6 * MB));
    expect(done.status).toBe(201);
    expect(done.body.type).toBe('mp4');
    const chunks = [];
    for await (const c of (await storage.read(done.body.key)).stream) chunks.push(c);
    expect(Buffer.concat(chunks).equals(file)).toBe(true);
    expect(await UploadPart.countDocuments()).toBe(0);
  });

  test('a missing piece, someone else’s pieces and bad numbers are refused', async () => {
    const piece = video(1000);
    expect((await send('ali', { upload: 'upload-two', part: 0, parts: 3 }, piece)).status).toBe(202);
    expect((await send('sara', { upload: 'upload-two', part: 1, parts: 2 }, piece)).status).toBe(400);
    expect((await send('ali', { upload: 'upload-two', part: 2, parts: 3 }, piece)).status).toBe(400);
    expect((await send('ali', { upload: 'upload-two', part: 5, parts: 3 }, piece)).status).toBe(400);
    expect((await send('ali', { upload: 'upload-two', part: 0, parts: 900 }, piece)).status).toBe(400);
  });

  test('pieces can’t add up to more than the limit', async () => {
    const at = (part) => ({ upload: 'upload-big', part, parts: 4 });
    expect((await send('ali', at(0), video(3 * MB), 'mechanic-document')).status).toBe(202);
    expect((await send('ali', at(1), video(3 * MB), 'mechanic-document')).status).toBe(202);
    const res = await send('ali', at(2), video(3 * MB), 'mechanic-document');
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/8 MB/);
    expect(await UploadPart.countDocuments()).toBe(0);
  });

  test('a Firebase key garbled while copying it between hosts still works', () => {
    const { loadJsonSetting } = require('../services/pushService');
    const key = { type: 'service_account', private_key: '-----BEGIN PRIVATE KEY-----\nabc\ndef\n-----END PRIVATE KEY-----\n', client_email: 'a@b.test' };
    const good = JSON.stringify(key, null, 2);
    const newlines = good.replace(/\\n/g, '\n');
    expect([good, newlines, newlines.replace(/"/g, '\\"'), good.replace(/\\n/g, '\\\n').replace(/"/g, '\\"')].map(loadJsonSetting)).toEqual([key, key, key, key]);
    expect(() => loadJsonSetting('{ nonsense')).toThrow();
  });

  test('each job runs once when due, even with several servers', async () => {
    const quiet = { error: (m) => { throw new Error(m); } };
    const now = new Date();
    const runs = await Promise.all([runDueJobs(quiet, now), runDueJobs(quiet, now), runDueJobs(quiet, now)]);
    expect(runs.flat().sort()).toEqual(['area-prices', 'backup-reminder', 'booking-reminders', 'car-reminders', 'guarantees', 'indexes', 'mechanic-roles', 'stock-alerts', 'unpaid-orders', 'waiting-emails', 'wider-search']);
    expect(await runDueJobs(quiet, now)).toEqual([]);
    expect(await runDueJobs(quiet, new Date(now.getTime() + 6 * 60_000))).toEqual(['waiting-emails', 'booking-reminders', 'wider-search']);
  });
});
