// src/components/Motion/Tilt.js
// 3D tilt towards the pointer with a moving glare. Pure CSS variables, no
// re-renders; only on devices with a real hover pointer.
import React, { useRef } from 'react';
import './Tilt.scss';

const canHover = typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const Tilt = ({ children, max = 8, className = '', as: Tag = 'div', ...rest }) => {
  const ref = useRef(null);
  const frame = useRef(0);
  if (!canHover || reduce) return <Tag className={className} {...rest}>{children}</Tag>;

  const move = (e) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      el.style.setProperty('--rx', `${(0.5 - py) * max}deg`);
      el.style.setProperty('--ry', `${(px - 0.5) * max}deg`);
      el.style.setProperty('--gx', `${px * 100}%`);
      el.style.setProperty('--gy', `${py * 100}%`);
    });
  };
  const leave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  };

  return (
    <Tag ref={ref} className={`tilt ${className}`} onPointerMove={move} onPointerLeave={leave} {...rest}>
      {children}
      <span className="tilt__glare" aria-hidden="true" />
    </Tag>
  );
};

export default Tilt;
