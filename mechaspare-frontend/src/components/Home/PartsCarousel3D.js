// src/components/Home/PartsCarousel3D.js
//
// A ring of part cards turning in 3D space (CSS 3D, GPU-only transforms).
// Auto-spins, drag/swipe to turn it with momentum, pauses on hover, and the
// card facing you is highlighted. Click a card to open the part.
// Reduced motion: a plain horizontal scroller instead.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Star } from 'lucide-react';
import { useT } from '../../i18n';
import PricePlate from '../Cards/PricePlate';
import './PartsCarousel3D.scss';

const pkr = (n) => `PKR ${Math.round(Number(n) || 0).toLocaleString('en-PK')}`;

const PartsCarousel3D = ({ parts }) => {
  const navigate = useNavigate();
  const t = useT();
  const ringRef = useRef(null);
  const state = useRef({ angle: 0, velocity: 0, dragging: false, lastX: 0, moved: 0, hover: false });
  const [front, setFront] = useState(0);
  const [cardW, setCardW] = useState(220);
  const reduce = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    const onResize = () => setCardW(window.innerWidth < 640 ? 172 : 250);
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const n = parts.length;
  const step = 360 / n;
  // Radius so neighbouring cards sit just apart around the ring.
  const radius = useMemo(() => Math.round((cardW / 2 + 18) / Math.tan(Math.PI / n)), [cardW, n]);

  useEffect(() => {
    if (reduce || !n) return undefined;
    let raf;
    let lastFront = -1;
    const tick = () => {
      const s = state.current;
      if (!s.dragging) {
        if (!s.hover) s.velocity += (-0.12 - s.velocity) * 0.02; // drift back to a slow spin
        else s.velocity *= 0.9;
        s.angle += s.velocity;
      }
      if (ringRef.current) ringRef.current.style.transform = `translateZ(${-radius}px) rotateY(${s.angle}deg)`;
      const f = ((Math.round(-s.angle / step) % n) + n) % n;
      if (f !== lastFront) { lastFront = f; setFront(f); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduce, n, radius, step]);

  if (!n) return null;

  if (reduce) {
    return (
      <div className="carousel-flat">
        {parts.map((p) => (
          <Link key={p.id} to={`/spare-parts/${p.id}`} className="c3d-card">
            <span className="c3d-card__img bay" data-cat={p.category}><img src={p.image} alt="" loading="lazy" /></span>
            <strong>{p.name}</strong>
            <span className="c3d-card__foot"><PricePlate value={p.price} size="sm" /></span>
          </Link>
        ))}
      </div>
    );
  }

  const down = (e) => {
    const s = state.current;
    s.dragging = true; s.lastX = e.clientX; s.moved = 0; s.velocity = 0;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const move = (e) => {
    const s = state.current;
    if (!s.dragging) return;
    const dx = e.clientX - s.lastX;
    s.lastX = e.clientX;
    s.moved += Math.abs(dx);
    const delta = dx * 0.25;
    s.angle += delta;
    s.velocity = delta;
  };
  const up = () => { state.current.dragging = false; };

  return (
    <div
      className="c3d"
      style={{ '--card-w': `${cardW}px` }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerEnter={() => { state.current.hover = true; }}
      onPointerLeave={() => { state.current.hover = false; up(); }}
      role="region"
      aria-label={t('Spare parts carousel. Drag to turn.')}
    >
      <div className="c3d__stage">
        <div className="c3d__ring" ref={ringRef}>
          {parts.map((p, i) => (
            <button
              type="button"
              key={p.id}
              className={`c3d-card ${i === front ? 'is-front' : ''}`}
              style={{ transform: `rotateY(${i * step}deg) translateZ(${radius}px)` }}
              onClick={() => { if (state.current.moved < 6) navigate(`/spare-parts/${p.id}`); }}
              aria-label={`${p.name}, ${pkr(p.price)}`}
              tabIndex={i === front ? 0 : -1}
            >
              <span className="c3d-card__img bay" data-cat={p.category}><img src={p.image} alt="" draggable="false" /></span>
              <span className="c3d-card__cat">{t(p.category)}</span>
              <strong>{p.name}</strong>
              <span className="c3d-card__foot">
                <PricePlate value={p.price} size="sm" />
                {p.rating > 0 && <em><Star size={13} /> {p.rating.toFixed(1)}</em>}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="c3d__floor" aria-hidden="true" />
      <p className="c3d__hint">{t('Drag to spin. Tap a part to see it.')}</p>
    </div>
  );
};

export default PartsCarousel3D;
