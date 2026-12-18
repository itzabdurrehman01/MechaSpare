const redis = require('redis');

class CacheService {
  constructor() {
    this.client = redis.createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379'
    });
    
    this.client.on('error', (err) => {
      console.error('Redis Client Error:', err);
    });
    
    this.client.on('connect', () => {
      console.log('Redis Client Connected');
    });
  }

  async connect() {
    if (!this.client.isOpen) {
      await this.client.connect();
    }
  }

  // Set cache with expiration
  async set(key, value, ttl = 3600) {
    try {
      await this.connect();
      const serializedValue = JSON.stringify(value);
      await this.client.setEx(key, ttl, serializedValue);
    } catch (error) {
      console.error('Cache set error:', error);
    }
  }

  // Get cache
  async get(key) {
    try {
      await this.connect();
      const value = await this.client.get(key);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      console.error('Cache get error:', error);
      return null;
    }
  }

  // Delete cache
  async del(key) {
    try {
      await this.connect();
      await this.client.del(key);
    } catch (error) {
      console.error('Cache delete error:', error);
    }
  }

  // Delete multiple keys
  async delMultiple(keys) {
    try {
      await this.connect();
      await this.client.del(keys);
    } catch (error) {
      console.error('Cache delete multiple error:', error);
    }
  }

  // Check if key exists
  async exists(key) {
    try {
      await this.connect();
      return await this.client.exists(key);
    } catch (error) {
      console.error('Cache exists error:', error);
      return false;
    }
  }

  // Set expiration for existing key
  async expire(key, ttl) {
    try {
      await this.connect();
      await this.client.expire(key, ttl);
    } catch (error) {
      console.error('Cache expire error:', error);
    }
  }

  // Get TTL for key
  async ttl(key) {
    try {
      await this.connect();
      return await this.client.ttl(key);
    } catch (error) {
      console.error('Cache TTL error:', error);
      return -1;
    }
  }

  // Increment counter
  async incr(key) {
    try {
      await this.connect();
      return await this.client.incr(key);
    } catch (error) {
      console.error('Cache increment error:', error);
      return 0;
    }
  }

  // Decrement counter
  async decr(key) {
    try {
      await this.connect();
      return await this.client.decr(key);
    } catch (error) {
      console.error('Cache decrement error:', error);
      return 0;
    }
  }

  // Hash operations
  async hset(key, field, value) {
    try {
      await this.connect();
      await this.client.hSet(key, field, JSON.stringify(value));
    } catch (error) {
      console.error('Cache hash set error:', error);
    }
  }

  async hget(key, field) {
    try {
      await this.connect();
      const value = await this.client.hGet(key, field);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      console.error('Cache hash get error:', error);
      return null;
    }
  }

  async hgetall(key) {
    try {
      await this.connect();
      const hash = await this.client.hGetAll(key);
      const result = {};
      for (const [field, value] of Object.entries(hash)) {
        result[field] = JSON.parse(value);
      }
      return result;
    } catch (error) {
      console.error('Cache hash get all error:', error);
      return {};
    }
  }

  // List operations
  async lpush(key, ...values) {
    try {
      await this.connect();
      const serializedValues = values.map(v => JSON.stringify(v));
      return await this.client.lPush(key, serializedValues);
    } catch (error) {
      console.error('Cache list push error:', error);
      return 0;
    }
  }

  async rpop(key) {
    try {
      await this.connect();
      const value = await this.client.rPop(key);
      return value ? JSON.parse(value) : null;
    } catch (error) {
      console.error('Cache list pop error:', error);
      return null;
    }
  }

  async lrange(key, start, stop) {
    try {
      await this.connect();
      const values = await this.client.lRange(key, start, stop);
      return values.map(v => JSON.parse(v));
    } catch (error) {
      console.error('Cache list range error:', error);
      return [];
    }
  }

  // Set operations
  async sadd(key, ...members) {
    try {
      await this.connect();
      return await this.client.sAdd(key, members);
    } catch (error) {
      console.error('Cache set add error:', error);
      return 0;
    }
  }

  async smembers(key) {
    try {
      await this.connect();
      return await this.client.sMembers(key);
    } catch (error) {
      console.error('Cache set members error:', error);
      return [];
    }
  }

  async sismember(key, member) {
    try {
      await this.connect();
      return await this.client.sIsMember(key, member);
    } catch (error) {
      console.error('Cache set is member error:', error);
      return false;
    }
  }

  // Cache patterns
  async cacheUser(userId, userData, ttl = 1800) {
    await this.set(`user:${userId}`, userData, ttl);
  }

  async getCachedUser(userId) {
    return await this.get(`user:${userId}`);
  }

  async cacheMechanic(mechanicId, mechanicData, ttl = 1800) {
    await this.set(`mechanic:${mechanicId}`, mechanicData, ttl);
  }

  async getCachedMechanic(mechanicId) {
    return await this.get(`mechanic:${mechanicId}`);
  }

  async cacheSpareParts(filters, parts, ttl = 3600) {
    const key = `spare-parts:${JSON.stringify(filters)}`;
    await this.set(key, parts, ttl);
  }

  async getCachedSpareParts(filters) {
    const key = `spare-parts:${JSON.stringify(filters)}`;
    return await this.get(key);
  }

  async cacheNearbyMechanics(location, mechanics, ttl = 300) {
    const key = `nearby-mechanics:${location.lat}:${location.lng}`;
    await this.set(key, mechanics, ttl);
  }

  async getCachedNearbyMechanics(location) {
    const key = `nearby-mechanics:${location.lat}:${location.lng}`;
    return await this.get(key);
  }

  async cacheServiceRequest(serviceId, serviceData, ttl = 1800) {
    await this.set(`service:${serviceId}`, serviceData, ttl);
  }

  async getCachedServiceRequest(serviceId) {
    return await this.get(`service:${serviceId}`);
  }

  // Rate limiting
  async checkRateLimit(identifier, limit = 100, window = 3600) {
    const key = `rate-limit:${identifier}`;
    const current = await this.incr(key);
    
    if (current === 1) {
      await this.expire(key, window);
    }
    
    return {
      allowed: current <= limit,
      remaining: Math.max(0, limit - current),
      resetTime: await this.ttl(key)
    };
  }

  // Session management
  async setSession(sessionId, sessionData, ttl = 86400) {
    await this.set(`session:${sessionId}`, sessionData, ttl);
  }

  async getSession(sessionId) {
    return await this.get(`session:${sessionId}`);
  }

  async deleteSession(sessionId) {
    await this.del(`session:${sessionId}`);
  }

  // Clear all cache
  async flushAll() {
    try {
      await this.connect();
      await this.client.flushAll();
    } catch (error) {
      console.error('Cache flush all error:', error);
    }
  }

  // Get cache statistics
  async getStats() {
    try {
      await this.connect();
      const info = await this.client.info('memory');
      const keyspace = await this.client.info('keyspace');
      return { info, keyspace };
    } catch (error) {
      console.error('Cache stats error:', error);
      return null;
    }
  }

  // Close connection
  async close() {
    if (this.client.isOpen) {
      await this.client.quit();
    }
  }
}


// Turn every method into a quiet no-op so callers work unchanged when the
// optional backing service isn't configured (it is optional per SETUP_GUIDE).
const disabledService = (Klass, name) => {
  const stub = {};
  Object.getOwnPropertyNames(Klass.prototype)
    .filter((m) => m !== 'constructor')
    .forEach((m) => { stub[m] = async () => null; });
  stub.healthCheck = async () => ({ status: 'disabled', service: name });
  stub.getStats = async () => ({ status: 'disabled', service: name });
  stub.enabled = false;
  return stub;
};

const redisEnabled = String(process.env.ENABLE_REDIS || '').toLowerCase() === 'true' || !!process.env.REDIS_URL;
module.exports = redisEnabled ? new CacheService() : disabledService(CacheService, 'redis');

