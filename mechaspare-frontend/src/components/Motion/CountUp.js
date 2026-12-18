// src/components/Motion/CountUp.js
// Animates a number from 0 when it first becomes visible.
import React, { useEffect, useRef, useState } from 'react';

const CountUp = ({ value = 0, duration = 900, format = (n) => n.toLocaleString('en-PK'), decimals = 0 }) => {
  const ref = useRef(null);
  const [shown, setShown] = useState(0);
  const target = Number(value) || 0;

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in window)) { setShown(target); return undefined; }
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now) => {
        const p = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        setShown(target * eased);
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    if (ref.current) io.observe(ref.current);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [target, duration]);

  const n = decimals ? Number(shown.toFixed(decimals)) : Math.round(shown);
  return <span ref={ref}>{format(n)}</span>;
};

export default CountUp;
