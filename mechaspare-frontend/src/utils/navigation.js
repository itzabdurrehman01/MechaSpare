// src/utils/navigation.js
// Where the driver is along a route, and what to do next. Points are [lat, lng].

const RAD = Math.PI / 180;

export const metres = (a, b) => {
  if (!a || !b) return Infinity;
  const x = Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2 + Math.cos(a[0] * RAD) * Math.cos(b[0] * RAD) * Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(x));
};

/**
 * The closest place on the path: `along` metres from its start, `off` metres away
 * from it, the `bearing` of the road there and the `total` length. Where a route uses the
 * same road twice, the pass nearest to `hint` (how far along we were) counts.
 */
export const placeOn = (path, at, hint = 0) => {
  const kx = Math.cos(at[0] * RAD) * 111320;
  const xy = ([lat, lng]) => [(lng - at[1]) * kx, (lat - at[0]) * 110574]; // flat metres around the driver
  let total = 0;
  const spots = [];
  for (let i = 1; i < path.length; i += 1) {
    const [ax, ay] = xy(path[i - 1]);
    const [bx, by] = xy(path[i]);
    const [dx, dy] = [bx - ax, by - ay];
    const length = Math.hypot(dx, dy);
    if (length) {
      const f = Math.min(1, Math.max(0, -(ax * dx + ay * dy) / length ** 2));
      spots.push({ along: total + f * length, off: Math.hypot(ax + f * dx, ay + f * dy), bearing: (Math.atan2(dx, dy) / RAD + 360) % 360 });
      total += length;
    }
  }
  if (!spots.length) return { along: 0, off: metres(path[0], at), bearing: 0, total: 0 };
  const nearest = Math.min(...spots.map((s) => s.off));
  const best = spots.filter((s) => s.off <= nearest + 20).reduce((a, b) => (Math.abs(b.along - hint) < Math.abs(a.along - hint) ? b : a));
  return { ...best, total };
};

/** What the driver sees for a route from the server: metres and minutes left, and the next turn. */
export const progress = (route, at, hint) => {
  const spot = placeOn(route.path, at, hint);
  const whole = route.distanceKm * 1000 || spot.total;
  const scale = spot.total ? whole / spot.total : 1; // the server measures along the road, we along the line
  const along = spot.along * scale;
  const left = Math.max(0, whole - along);
  const turn = (route.turns || []).find((x) => x.at > along + 8) || null;
  return {
    ...spot,
    left,
    minutes: Math.max(1, Math.round((route.durationMin * left) / (whole || 1))),
    turn,
    turnIn: turn ? turn.at - along : null,
  };
};

/** 1,240 m reads as 1.2 km, 87 m as 90 m. */
export const roadDistance = (t, m) => (m >= 950 ? t('{km} km', { km: (m / 1000).toFixed(1) }) : t('{n} m', { n: Math.max(10, Math.round(m / 10) * 10) }));

const DO = {
  left: ['Turn left', 'Turn left onto {road}'],
  right: ['Turn right', 'Turn right onto {road}'],
  'slight left': ['Keep left', 'Keep left onto {road}'],
  'slight right': ['Keep right', 'Keep right onto {road}'],
  'sharp left': ['Turn sharp left', 'Turn sharp left onto {road}'],
  'sharp right': ['Turn sharp right', 'Turn sharp right onto {road}'],
  uturn: ['Make a U-turn', 'Make a U-turn'],
};
export const turnText = (t, turn, dropOff = false) => {
  if (!turn) return dropOff ? t('Follow the line to the drop-off') : t('Follow the line to the customer');
  if (turn.kind === 'arrive') return dropOff ? t('You reach the drop-off') : t('You reach the customer');
  if (turn.kind === 'roundabout') return turn.exit ? t('At the roundabout, take exit {n}', { n: turn.exit }) : t('Go through the roundabout');
  const [plain, onto] = DO[turn.kind] || ['Go straight on', 'Go straight on'];
  return turn.road ? t(onto, { road: turn.road }) : t(plain);
};
