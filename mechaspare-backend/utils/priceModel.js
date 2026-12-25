// utils/priceModel.js
//
// Learns what each job costs in each area, from real prices.
//
// It is a Gaussian process. Every price is compared with that job's starting
// price, and the model learns how far off that is: everywhere, for the job, in
// the city, in the neighbourhood, for that job in that neighbourhood, and at
// night. Prices nearby count more than ones far away. With nothing to learn from
// it answers with the starting price and a wide range; as prices come in the
// answer moves towards them and the range gets narrower.
//
// Only maths here; services/areaPrices.js brings the data.

const DEFAULTS = { amplitude: 1, noise: 1 };
// How far prices usually differ (in log units: 0.2 is about 20%).
// Mostly per job: dear fuel delivery somewhere says little about brakes there.
const SD = { overall: 0.08, job: 0.2, city: 0.12, area: 0.12, jobArea: 0.22, night: 0.12 };
const REACH = { city: 25, area: 3, jobArea: 4 }; // km
const MAX_POINTS = 350;      // similar prices are merged first, so this covers thousands
const WIDTH = 1.5;           // range = fair price ± this many standard deviations
const LIMIT = [0.4, 3];      // a fair price never leaves this many times the starting price
const RANGE_LIMIT = [0.35, 4];
const LEARN_FROM = 25;       // full-weight prices needed before it also tunes how much areas differ

const rad = (d) => (d * Math.PI) / 180;
const km = (a, b) => {
  const x = rad(b[1] - a[1]) * Math.cos(rad((a[0] + b[0]) / 2));
  const y = rad(b[0] - a[0]);
  return 6371 * Math.sqrt(x * x + y * y);
};
const bump = (d, reach) => Math.exp(-(d * d) / (2 * reach * reach));

const kernel = (a, b, amplitude) => {
  const d = km(a.at, b.at);
  const same = a.job === b.job ? 1 : 0;
  return amplitude * amplitude * (
    SD.overall ** 2 + same * SD.job ** 2
    + SD.city ** 2 * bump(d, REACH.city) + SD.area ** 2 * bump(d, REACH.area)
    + same * SD.jobArea ** 2 * bump(d, REACH.jobArea)
    + (a.night && b.night ? SD.night ** 2 : 0)
  );
};

/** Cholesky factor (lower triangle) of a symmetric matrix, as rows. */
const cholesky = (A) => {
  const n = A.length;
  const L = Array.from({ length: n }, () => new Float64Array(n));
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j <= i; j += 1) {
      let s = A[i][j];
      for (let k = 0; k < j; k += 1) s -= L[i][k] * L[j][k];
      if (i === j) {
        if (s <= 0) throw new Error('Prices could not be learned: matrix is not positive');
        L[i][i] = Math.sqrt(s);
      } else L[i][j] = s / L[j][j];
    }
  }
  return L;
};
const forward = (L, b) => {
  const x = new Float64Array(b.length);
  for (let i = 0; i < b.length; i += 1) {
    let s = b[i];
    for (let k = 0; k < i; k += 1) s -= L[i][k] * x[k];
    x[i] = s / L[i][i];
  }
  return x;
};
const backward = (L, b) => {
  const n = b.length;
  const x = new Float64Array(n);
  for (let i = n - 1; i >= 0; i -= 1) {
    let s = b[i];
    for (let k = i + 1; k < n; k += 1) s -= L[k][i] * x[k];
    x[i] = s / L[i][i];
  }
  return x;
};

/**
 * Merge prices for the same job within about a kilometre.
 * sample: { job, at: [lat, lng], night, y: log(price / starting price), weight, spread, real }
 * `real` is false for prices from websites.
 */
const merge = (samples) => {
  const groups = new Map();
  for (const s of samples) {
    const key = `${s.job}|${Math.round(s.at[0] * 100)}|${Math.round(s.at[1] * 100)}|${s.night ? 1 : 0}`;
    const g = groups.get(key) || { job: s.job, night: !!s.night, spread: s.spread, lat: 0, lng: 0, w: 0, y: 0, yy: 0, real: 0, count: 0 };
    g.lat += s.at[0] * s.weight; g.lng += s.at[1] * s.weight;
    g.w += s.weight; g.y += s.y * s.weight; g.yy += s.y * s.y * s.weight; if (s.real !== false) { g.count += 1; g.real += s.weight; }
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.w - a.w).slice(0, MAX_POINTS).map((g) => {
    const y = g.y / g.w;
    return { job: g.job, night: g.night, spread: g.spread, at: [g.lat / g.w, g.lng / g.w], w: g.w, y, within: Math.max(0, g.yy - g.w * y * y), real: g.real, count: g.count };
  });
};

const solve = (points, { amplitude, noise }) => {
  const K = points.map((p, i) => {
    const row = new Float64Array(points.length);
    for (let j = 0; j <= i; j += 1) row[j] = kernel(p, points[j], amplitude);
    row[i] += (noise * p.spread) ** 2 / p.w;
    return row;
  });
  const L = cholesky(K);
  const half = forward(L, points.map((p) => p.y));
  return { L, half, alpha: backward(L, half) };
};

/** How well these settings explain the prices (higher is better), with a pull towards the defaults. */
const score = (points, params) => {
  const { L, half } = solve(points, params);
  let s = 0;
  points.forEach((p, i) => {
    const v = (params.noise * p.spread) ** 2;
    s -= 0.5 * half[i] ** 2 + Math.log(L[i][i]);
    s -= 0.5 * (p.within / v + Math.max(0, p.w - 1) * Math.log(v));
  });
  return s - 0.5 * (Math.log(params.noise) / 0.5) ** 2 - 0.5 * (Math.log(params.amplitude) / 0.5) ** 2;
};

const tune = (points) => {
  let best = { ...DEFAULTS };
  let top = score(points, best);
  for (const grid of [{ noise: [0.4, 0.55, 0.75, 1.3, 1.7], amplitude: [0.5, 0.7, 1.4, 1.9] }, { noise: [0.4, 0.55, 0.75, 1, 1.3, 1.7], amplitude: [0.5, 0.7, 1, 1.4, 1.9] }]) {
    for (const [name, values] of Object.entries(grid)) {
      for (const value of values) {
        const params = { ...best, [name]: value };
        const s = score(points, params);
        if (s > top) { top = s; best = params; }
      }
    }
  }
  return best;
};

/** Ready to answer from merged points and settings. */
const build = (points, params = DEFAULTS) => ({ points, params, ...(points.length ? solve(points, params) : { L: [], alpha: [] }) });

const train = (samples) => {
  const points = merge(samples);
  return build(points, samples.reduce((n, s) => (s.real === false ? n : n + s.weight), 0) >= LEARN_FROM ? tune(points) : { ...DEFAULTS });
};

/** Log of (price / starting price): the best guess and how sure it is. */
const guess = (model, x) => {
  const a = model.params.amplitude;
  const k = model.points.map((p) => kernel(x, p, a));
  let mean = 0;
  k.forEach((v, i) => { mean += v * model.alpha[i]; });
  let known = 0;
  if (k.length) forward(model.L, k).forEach((v) => { known += v * v; });
  return { mean, variance: Math.max(0, kernel(x, x, a) - known) };
};

const clamp = (v, [low, high]) => Math.min(high, Math.max(low, v));

/** { fair, min, max } in PKR for x = { job, at, night, spread }, given the job's starting price. */
const predict = (model, x, start) => {
  const { mean, variance } = guess(model, x);
  const sd = Math.sqrt(variance + (model.params.noise * x.spread) ** 2);
  const fair = Math.round((start * clamp(Math.exp(mean), LIMIT)) / 50) * 50;
  return {
    fair,
    min: Math.floor((start * clamp(Math.exp(mean - WIDTH * sd), RANGE_LIMIT)) / 50) * 50,
    max: Math.ceil((start * clamp(Math.exp(mean + WIDTH * sd), RANGE_LIMIT)) / 50) * 50
  };
};

/** Real prices this model has seen for a job near a place. */
const seenNear = (model, x, within = 5) => model.points.reduce((n, p) => (p.job === x.job && km(p.at, x.at) <= within ? n + p.count : n), 0);

/**
 * How far off it is on prices it hasn't seen: each group of prices is guessed
 * from all the others. `starting` is the same for the starting prices alone.
 */
const accuracy = (model) => {
  const { points, L, alpha } = model;
  if (points.filter((p) => p.count).length < 5) return null;
  const misses = points.map((p, i) => {
    const unit = new Float64Array(points.length); unit[i] = 1;
    let inv = 0;
    forward(L, unit).forEach((v) => { inv += v * v; });
    const without = p.y - alpha[i] / inv;
    return [Math.abs(Math.exp(without - p.y) - 1), Math.abs(Math.exp(-p.y) - 1), p.real];
  });
  const total = misses.reduce((n, m) => n + m[2], 0);
  const average = (c) => Math.round((misses.reduce((n, m) => n + m[c] * m[2], 0) / total) * 100);
  return { learned: average(0), starting: average(1) };
};

module.exports = { train, build, predict, seenNear, accuracy, km };
