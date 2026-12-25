import { placeOn, progress, roadDistance, turnText } from './navigation';

const t = (s, v = {}) => s.replace(/\{(\w+)\}/g, (m, k) => v[k]);
// 1 km north, then about 1 km east.
const path = [[33.7, 73.0], [33.709, 73.0], [33.709, 73.0108]];
const route = { path, distanceKm: 2, durationMin: 4, turns: [{ kind: 'right', road: 'Jinnah Avenue', at: 1000 }, { kind: 'arrive', road: '', at: 2000 }] };

test('finds how far along the route the driver is and which way the road goes', () => {
  const at = placeOn(path, [33.7045, 73.0002]);
  expect(at.along).toBeGreaterThan(480);
  expect(at.along).toBeLessThan(520);
  expect(at.off).toBeLessThan(25);
  expect(Math.round(at.bearing) % 360).toBe(0);
  expect(placeOn(path, [33.7045, 73.004]).off).toBeGreaterThan(300);
});

test('gives the next turn, then the one after it, with time left', () => {
  const first = progress(route, [33.7045, 73.0]);
  expect(first.turn.kind).toBe('right');
  expect(Math.round(first.turnIn / 100)).toBe(5);
  expect(first.minutes).toBe(3);
  const second = progress(route, [33.709, 73.005], first.along);
  expect(second.turn.kind).toBe('arrive');
  expect(Math.round(second.bearing)).toBe(90);
  expect(progress(route, path[2], 1900).left).toBeLessThan(10);
});

test('on a road driven there and back, it stays on the right pass', () => {
  const back = [[33.7, 73.0], [33.709, 73.0], [33.7, 73.0001]];
  expect(placeOn(back, [33.7045, 73.0], 400).along).toBeLessThan(600);
  expect(placeOn(back, [33.7045, 73.0], 1400).along).toBeGreaterThan(1400);
});

test('reads like directions', () => {
  expect(turnText(t, route.turns[0])).toBe('Turn right onto Jinnah Avenue');
  expect(turnText(t, { kind: 'left', road: '' })).toBe('Turn left');
  expect(turnText(t, { kind: 'roundabout', exit: 2 })).toBe('At the roundabout, take exit 2');
  expect(roadDistance(t, 87)).toBe('90 m');
  expect(roadDistance(t, 1240)).toBe('1.2 km');
});
