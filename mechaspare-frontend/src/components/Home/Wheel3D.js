// src/components/Home/Wheel3D.js
//
// A wheel built from CSS 3D layers (tyre, alloy rim, brake disc, caliper).
// It tilts towards the pointer and the rim turns slowly. Everything moves
// with `transform` only, so it runs on the GPU compositor and costs almost
// nothing compared with a WebGL scene or a 3D library.

import React, { useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform, useReducedMotion } from 'framer-motion';
import './Wheel3D.scss';
import { useT } from '../../i18n';

const TYRE_LAYERS = 14;   // stacked rings that give the tyre its width
const SPOKES = 5;

const Wheel3D = () => {
  const t = useT();
  const ref = useRef(null);
  const reduceMotion = useReducedMotion();
  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const spring = { stiffness: 120, damping: 18, mass: 0.6 };
  const rotateY = useSpring(useTransform(px, [-0.5, 0.5], [-38, 2]), spring);
  const rotateX = useSpring(useTransform(py, [-0.5, 0.5], [16, -16]), spring);

  const handlePointerMove = (e) => {
    if (reduceMotion || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width - 0.5);
    py.set((e.clientY - r.top) / r.height - 0.5);
  };
  const handlePointerLeave = () => { px.set(0); py.set(0); };

  return (
    <div
      ref={ref}
      className="wheel3d"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-hidden="true"
    >
      <div className="wheel3d__shadow" />
      <motion.div className="wheel3d__body" style={{ rotateX, rotateY }}>
        {/* Tyre: rings stacked in depth, the outermost ones carry the tread */}
        {Array.from({ length: TYRE_LAYERS }, (_, i) => (
          <div
            key={i}
            className={`wheel3d__tyre ${i === 0 || i === TYRE_LAYERS - 1 ? 'wheel3d__tyre--wall' : ''}`}
            style={{ transform: `translateZ(${(i - TYRE_LAYERS / 2) * 4}px)` }}
          />
        ))}

        {/* Brake disc and caliper sit just behind the rim and do not turn */}
        <div className="wheel3d__disc" style={{ transform: 'translateZ(-6px)' }}>
          <div className="wheel3d__disc-holes" />
        </div>
        <div className="wheel3d__caliper" style={{ transform: 'translateZ(4px) rotate(-38deg) translateX(92%)' }}>
          <span>{t('MS')}</span>
        </div>

        {/* Rim turns */}
        <div className="wheel3d__rim" style={{ transform: 'translateZ(26px)' }}>
          <div className={`wheel3d__spin ${reduceMotion ? '' : 'is-spinning'}`}>
            <div className="wheel3d__lip" />
            {Array.from({ length: SPOKES }, (_, i) => (
              <div key={i} className="wheel3d__spoke" style={{ transform: `rotate(${(360 / SPOKES) * i}deg)` }} />
            ))}
            <div className="wheel3d__hub">
              {Array.from({ length: SPOKES }, (_, i) => (
                <i key={i} style={{ transform: `rotate(${(360 / SPOKES) * i + 36}deg) translateY(-15px)` }} />
              ))}
              <b />
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default Wheel3D;
