// utils/geoProviders.js
//
// Address search, reverse geocoding and road routes from OpenStreetMap
// services (Nominatim + OSRM). Calls go through the backend so the browser
// never talks to them directly, results are cached, and Nominatim's
// one-request-per-second rule is respected.
//
// Coordinates in this app are [lat, lng].

const NOMINATIM = process.env.NOMINATIM_URL || 'https://nominatim.openstreetmap.org';
const OSRM = process.env.OSRM_URL || 'https://router.project-osrm.org';
const USER_AGENT = process.env.GEO_USER_AGENT || 'MechaSpare/1.0 (mechanic booking app)';

const cache = new Map();
const CACHE_MAX = 500;
const CACHE_TTL = 24 * 60 * 60 * 1000;

const cached = async (key, fn) => {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_TTL) return hit.value;
  const value = await fn();
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
  cache.set(key, { at: Date.now(), value });
  return value;
};

// Serialise Nominatim calls at >= 1.1s apart.
let nominatimQueue = Promise.resolve();
let lastNominatimCall = 0;
const throttleNominatim = (fn) => {
  const run = nominatimQueue.then(async () => {
    const wait = lastNominatimCall + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastNominatimCall = Date.now();
    return fn();
  });
  nominatimQueue = run.catch(() => {});
  return run;
};

const getJson = async (url, timeoutMs = 8000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'en' },
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`Upstream ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
};

const shortAddress = (a = {}, displayName = '') => {
  const parts = [
    a.road || a.pedestrian || a.neighbourhood,
    a.suburb || a.quarter || a.city_district,
    a.city || a.town || a.village || a.county
  ].filter(Boolean);
  return parts.length ? [...new Set(parts)].join(', ') : displayName.split(',').slice(0, 3).join(',');
};

const searchPlaces = (query) => {
  const q = String(query).trim().slice(0, 120);
  return cached(`s:${q.toLowerCase()}`, () => throttleNominatim(async () => {
    const url = `${NOMINATIM}/search?format=jsonv2&addressdetails=1&limit=6&countrycodes=pk&q=${encodeURIComponent(q)}`;
    const rows = await getJson(url);
    return rows.map((r) => ({
      id: String(r.place_id),
      name: r.name || shortAddress(r.address, r.display_name),
      address: shortAddress(r.address, r.display_name),
      fullAddress: r.display_name,
      city: r.address?.city || r.address?.town || r.address?.village || '',
      province: r.address?.state || '',
      coordinates: [Number(r.lat), Number(r.lon)]
    }));
  }));
};

const reverseGeocode = (lat, lng) => {
  // ~11 m grid so small map nudges reuse the cache.
  const key = `r:${Number(lat).toFixed(4)},${Number(lng).toFixed(4)}`;
  return cached(key, () => throttleNominatim(async () => {
    const url = `${NOMINATIM}/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${lat}&lon=${lng}`;
    const r = await getJson(url);
    return {
      address: shortAddress(r.address, r.display_name || ''),
      fullAddress: r.display_name || '',
      city: r.address?.city || r.address?.town || r.address?.village || '',
      province: r.address?.state || '',
      coordinates: [Number(lat), Number(lng)]
    };
  }));
};

// One turn for the mechanic's directions. `at` is how far along the route it comes, in metres.
const turnOf = ({ maneuver = {}, name = '', ref = '' }, at) => {
  const { type, modifier = 'straight', exit } = maneuver;
  const kind = /roundabout|rotary/.test(type) ? 'roundabout' : type === 'arrive' ? 'arrive' : modifier;
  return { kind, road: name || ref || '', at: Math.round(at), ...(exit && kind === 'roundabout' ? { exit } : {}) };
};
const turnsOf = (route) => {
  let at = 0;
  return (route.legs || []).flatMap((l) => l.steps || []).flatMap((s) => {
    const { type } = s.maneuver || {};
    const turn = turnOf(s, at);
    at += s.distance || 0;
    // Nothing to do: setting off, leaving a roundabout, or a road that only changes its name.
    return type === 'depart' || /^exit (roundabout|rotary)/.test(type) || turn.kind === 'straight' ? [] : [turn];
  });
};

// Driving route between two [lat, lng] points. Returns the path as [lat, lng] pairs,
// with every turn when `turns` is asked for.
const drivingRoute = (from, to, { turns = false } = {}) => {
  const key = `o${turns ? 't' : ''}:${from.map((n) => n.toFixed(4))}>${to.map((n) => n.toFixed(4))}`;
  return cached(key, async () => {
    const url = `${OSRM}/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson${turns ? '&steps=true' : ''}`;
    const data = await getJson(url, 10000);
    const route = data.routes && data.routes[0];
    if (!route) throw new Error('No route');
    return {
      distanceKm: Math.round((route.distance / 1000) * 10) / 10,
      durationMin: Math.max(1, Math.round(route.duration / 60)),
      path: route.geometry.coordinates.map(([lng, lat]) => [lat, lng]),
      ...(turns ? { turns: turnsOf(route) } : {})
    };
  });
};

module.exports = { searchPlaces, reverseGeocode, drivingRoute, turnsOf };
