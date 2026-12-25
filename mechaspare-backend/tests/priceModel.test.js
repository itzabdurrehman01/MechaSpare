// The price model on made-up cities where the true prices are known.
const { train, predict, accuracy, seenNear } = require('../utils/priceModel');

// Same "random" numbers every time.
const random = (seed) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const START = { battery: 2000, tyre: 1500, brakes: 2500 };
const SPREAD = { battery: 0.22, tyre: 0.22, brakes: 0.4 };
const PLACES = { cheap: { at: [33.6, 73.04], times: 0.75 }, dear: { at: [33.72, 73.06], times: 1.3 }, lahore: { at: [31.52, 74.35], times: 1.05 } };
const jobs = Object.keys(START);

const market = (n, seed = 7) => {
  const r = random(seed);
  const bell = () => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
  return Array.from({ length: n }, () => {
    const place = Object.values(PLACES)[Math.floor(r() * 3)];
    const job = jobs[Math.floor(r() * 3)];
    return { job, at: place.at.map((c) => c + (r() - 0.5) * 0.03), night: false, spread: SPREAD[job], weight: 1, y: Math.log(place.times) + bell() * SPREAD[job] * 0.7 };
  });
};
const ask = (model, job, at) => predict(model, { job, at, night: false, spread: SPREAD[job] }, START[job]);
const miss = (model) => {
  const all = jobs.flatMap((j) => Object.values(PLACES).map((p) => Math.abs(ask(model, j, p.at).fair / (START[j] * p.times) - 1)));
  return all.reduce((a, b) => a + b) / all.length;
};

test('with nothing to learn from it answers the starting price and a wide range', () => {
  const p = ask(train([]), 'battery', PLACES.dear.at);
  expect(p.fair).toBe(2000);
  expect(p.min).toBeLessThan(1400);
  expect(p.max).toBeGreaterThan(2900);
});

test('it learns each area’s prices, and gets closer with more of them', () => {
  const [none, some, many] = [0, 30, 600].map((n) => miss(train(market(n))));
  expect(none).toBeGreaterThan(0.18);
  expect(some).toBeLessThan(none * 0.8);
  expect(many).toBeLessThan(0.05);
  const model = train(market(600));
  expect(ask(model, 'tyre', PLACES.cheap.at).fair).toBeLessThan(1250);
  expect(ask(model, 'tyre', PLACES.dear.at).fair).toBeGreaterThan(1800);
});

test('the range gets narrower, and still holds about nine in ten new prices', () => {
  const model = train(market(600));
  const width = (m) => { const p = ask(m, 'battery', PLACES.dear.at); return p.max / p.min; };
  expect(width(model)).toBeLessThan(width(train([])) * 0.75);
  const fresh = market(1000, 99);
  const inside = fresh.filter((s) => { const p = ask(model, s.job, s.at); const price = START[s.job] * Math.exp(s.y); return price >= p.min && price <= p.max; }).length;
  expect(inside / 1000).toBeGreaterThan(0.8);
  expect(inside / 1000).toBeLessThan(0.97);
});

test('a place it has never seen isn’t given another city’s prices', () => {
  const only = train(market(300).filter((s) => s.at[0] > 33.66).map((s) => ({ ...s, y: Math.log(2) })));
  const near = ask(only, 'battery', PLACES.dear.at).fair;
  const far = ask(only, 'battery', [24.86, 67.0]).fair;
  expect(near).toBeGreaterThan(3700);
  expect(far).toBeLessThan(near * 0.85);
  expect(seenNear(only, { job: 'battery', at: [24.86, 67.0] })).toBe(0);
});

test('one job’s prices move other jobs there only a little', () => {
  const fuel = train(Array.from({ length: 10 }, () => ({ job: 'fuel', at: PLACES.dear.at, spread: 0.22, weight: 1, y: Math.log(2.5) })));
  expect(predict(fuel, { job: 'fuel', at: PLACES.dear.at, spread: 0.22 }, 2000).fair).toBeGreaterThan(4300);
  expect(ask(fuel, 'brakes', PLACES.dear.at).fair).toBeLessThan(3400);
});

test('its own check says it beats the starting prices', () => {
  const a = accuracy(train(market(400)));
  expect(a.learned).toBeLessThan(a.starting);
  expect(accuracy(train(market(2)))).toBeNull();
});

test('wild prices can’t push it past its limits, and a big town is quick to learn', () => {
  const wild = train(Array.from({ length: 200 }, () => ({ job: 'battery', at: PLACES.dear.at, spread: 0.22, weight: 1, y: Math.log(5.9) })));
  expect(ask(wild, 'battery', PLACES.dear.at).fair).toBeLessThanOrEqual(6000);
  const r = random(3);
  const wide = market(5000).map((s) => ({ ...s, at: s.at.map((c) => c + (r() - 0.5)) }));
  const began = Date.now();
  expect(train(wide).points.length).toBeLessThanOrEqual(350);
  expect(Date.now() - began).toBeLessThan(8000);
});
