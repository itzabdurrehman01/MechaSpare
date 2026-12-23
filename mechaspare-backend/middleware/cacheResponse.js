// middleware/cacheResponse.js
// Cache public GET responses for a short time (the parts catalogue).
const cacheService = require('../services/cacheService');

const cacheResponse = (prefix, ttlSeconds) => async (req, res, next) => {
  if (req.method !== 'GET' || req.headers.authorization) return next();
  const key = `${prefix}${req.originalUrl}`;
  const hit = await cacheService.get(key);
  if (hit) { res.set('X-Cache', 'HIT'); return res.json(hit); }
  const json = res.json.bind(res);
  res.json = (body) => {
    if (res.statusCode === 200) cacheService.set(key, body, ttlSeconds);
    res.set('X-Cache', 'MISS');
    return json(body);
  };
  return next();
};

// Call after anything that changes parts or stock.
const clearPartsCache = () => cacheService.delPrefix('parts:');

module.exports = { cacheResponse, clearPartsCache };
