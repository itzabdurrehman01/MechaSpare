// src/hooks/useNavigation.js
//
// Directions from the driver's GPS position to `target`. The route is asked for
// once, then again only when the driver leaves it, and now and then in case it could
// not be found: the free routing service shouldn't be asked at every move.
import { useEffect, useMemo, useRef, useState } from 'react';
import { bookingService } from '../services/bookingService';
import { placeOn, progress } from '../utils/navigation';

const OFF_ROUTE = 50; // metres
const ASK_EVERY = 10_000;
const RETRY = 30_000; // when only a straight line was available

const useNavigation = (active, position, target) => {
  const [route, setRoute] = useState(null);
  const asked = useRef({ at: 0, n: 0 });
  const along = useRef(0);
  const here = useRef(position);
  here.current = position;

  const now = useMemo(() => (route && position ? progress(route, position, along.current) : null), [route, position]);
  useEffect(() => { if (now) along.current = now.along; }, [now]);

  const started = !!position;
  // A car park can be far from the nearest road, so what counts is getting further away.
  const lost = !!now && now.off > (route.startsOff || 0) + OFF_ROUTE;
  const targetKey = target?.join(',');

  useEffect(() => {
    if (!active || !started || !targetKey) return undefined;
    const goal = targetKey.split(',').map(Number);
    const ask = async () => {
      asked.current = { at: Date.now(), n: asked.current.n + 1 };
      const { n } = asked.current;
      const from = here.current;
      try {
        const found = await bookingService.route(from, goal, { turns: true });
        if (n !== asked.current.n) return; // a newer one is on its way
        along.current = 0;
        setRoute({ ...found, startsOff: placeOn(found.path, from).off });
      } catch { /* keep the route we have */ }
    };
    if (!route) { ask(); const again = setInterval(ask, RETRY); return () => clearInterval(again); }
    if (!lost && !route.approximate) return undefined;
    const wait = lost ? Math.max(0, asked.current.at + ASK_EVERY - Date.now()) : RETRY;
    const timer = setTimeout(ask, wait);
    return () => clearTimeout(timer);
  }, [active, started, targetKey, route, lost]);

  return { route, now, lost };
};

export default useNavigation;
