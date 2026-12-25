// services/cacheService.js
//
// Small cache for expensive reads (admin stats, the parts catalogue).
// Uses Redis when REDIS_URL (or ENABLE_REDIS=true) is set, so several server
// instances share it; otherwise an in-memory cache in this process.
// Cache failures never break a request: they just mean a cache miss.

const enabled = () => String(process.env.ENABLE_REDIS || '').toLowerCase() === 'true' || !!process.env.REDIS_URL;

class MemoryStore {
  constructor(maxEntries = 2000) {
    this.map = new Map();
    this.max = maxEntries;
  }
  async get(key) {
    const e = this.map.get(key);
    if (!e) return null;
    if (e.expires < Date.now()) { this.map.delete(key); return null; }
    return e.value;
  }
  async set(key, value, ttl) {
    if (this.map.size >= this.max) this.map.delete(this.map.keys().next().value); // drop oldest
    // On Vercel another copy of the server may have changed the data, so don't keep it long.
    const seconds = process.env.VERCEL ? Math.min(ttl, 10) : ttl;
    this.map.set(key, { value, expires: Date.now() + seconds * 1000 });
  }
  async del(keys) { keys.forEach((k) => this.map.delete(k)); }
  async delPrefix(prefix) { [...this.map.keys()].filter((k) => k.startsWith(prefix)).forEach((k) => this.map.delete(k)); }
  async flush() { this.map.clear(); }
  async stats() { return { type: 'memory', keys: this.map.size }; }
}

class RedisStore {
  constructor() {
    const redis = require('redis');
    this.client = redis.createClient({ url: process.env.REDIS_URL || 'redis://localhost:6379' });
    this.client.on('error', () => {}); // reported once on connect failure below
    this.ready = this.client.connect().then(() => true).catch((err) => {
      console.error(`Cache: Redis unavailable (${err.message}); caching is off`);
      return false;
    });
  }
  async ok() { return (await this.ready) && this.client.isOpen; }
  async get(key) { if (!(await this.ok())) return null; const v = await this.client.get(key); return v ? JSON.parse(v) : null; }
  async set(key, value, ttl) { if (await this.ok()) await this.client.setEx(key, ttl, JSON.stringify(value)); }
  async del(keys) { if (keys.length && (await this.ok())) await this.client.del(keys); }
  async delPrefix(prefix) {
    if (!(await this.ok())) return;
    for await (const key of this.client.scanIterator({ MATCH: `${prefix}*`, COUNT: 200 })) await this.client.del(key);
  }
  async flush() { if (await this.ok()) await this.client.flushDb(); }
  async stats() { return { type: 'redis', connected: await this.ok(), keys: (await this.ok()) ? await this.client.dbSize() : 0 }; }
}

let store = null;
const backend = () => { if (!store) store = enabled() ? new RedisStore() : new MemoryStore(); return store; };
const safe = (fn, fallback = null) => async (...args) => { try { return await fn(...args); } catch { return fallback; } };

const cacheService = {
  get: safe((key) => backend().get(key)),
  set: safe((key, value, ttl = 300) => backend().set(key, value, ttl)),
  del: safe((key) => backend().del([key])),
  delMultiple: safe((keys) => backend().del(keys)),
  delPrefix: safe((prefix) => backend().delPrefix(prefix)),
  flushAll: safe(() => backend().flush()),
  getStats: safe(() => backend().stats(), { type: 'unknown' }),
  /** Cached read: returns the cached value or computes, stores and returns it. */
  wrap: async (key, ttl, compute) => {
    const hit = await cacheService.get(key);
    if (hit !== null && hit !== undefined) return hit;
    const value = await compute();
    await cacheService.set(key, value, ttl);
    return value;
  },
};

module.exports = cacheService;
