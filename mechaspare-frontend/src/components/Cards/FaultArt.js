// src/components/Cards/FaultArt.js
// Small drawings of what's gone wrong, one per symptom. The moving parts have
// class "a" and only run when the card is live (see _cards.scss).
import React from 'react';

const INK = '#1c2127';
const STEEL = '#8794a1';
const PALE = '#ffffff';
const YELLOW = '#f2b705';
const RED = '#d6342c';
const BLUE = '#1f5eff';

const Wheel = ({ cx, cy, r, className }) => (
  <g className={className}>
    <circle cx={cx} cy={cy} r={r} fill={INK} />
    <circle cx={cx} cy={cy} r={r * 0.62} fill="#d3dae0" />
    {[0, 72, 144, 216, 288].map((a) => (
      <rect key={a} x={cx - r * 0.07} y={cy - r * 0.6} width={r * 0.14} height={r * 0.6} rx={1} fill={STEEL} transform={`rotate(${a} ${cx} ${cy})`} />
    ))}
    <circle cx={cx} cy={cy} r={r * 0.16} fill={INK} />
  </g>
);

const Puffs = ({ x, y, fill = '#a9b4be' }) => (
  <>
    <circle className="a f-puff" cx={x} cy={y} r="9" fill={fill} />
    <circle className="a f-puff f-puff--2" cx={x + 14} cy={y - 4} r="7" fill={fill} />
    <circle className="a f-puff f-puff--3" cx={x - 12} cy={y - 2} r="6" fill={fill} />
  </>
);

const ART = {
  clicks: (
    <>
      <rect x="28" y="18" width="14" height="9" rx="2" fill={RED} />
      <rect x="78" y="18" width="14" height="9" rx="2" fill={STEEL} />
      <rect x="16" y="26" width="88" height="54" rx="6" fill={INK} />
      <rect x="25" y="46" width="70" height="24" rx="4" fill="#3b444e" />
      <rect className="a f-charge" x="29" y="50" width="62" height="16" rx="2" fill={RED} />
      <path d="M35 32v8M31 36h8" stroke={PALE} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M81 36h8" stroke={PALE} strokeWidth="2.6" strokeLinecap="round" />
    </>
  ),
  cranks: (
    <>
      <circle cx="60" cy="46" r="34" fill="#3b444e" />
      <circle cx="60" cy="46" r="25" fill={INK} />
      <path d="M38 22 A33 33 0 0 1 48 15" stroke={YELLOW} strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M72 15 A33 33 0 0 1 82 22" stroke={RED} strokeWidth="4" fill="none" strokeLinecap="round" />
      <g className="a f-key">
        <rect x="57" y="34" width="6" height="24" rx="2" fill="#d3dae0" />
        <rect x="47" y="54" width="26" height="28" rx="9" fill={YELLOW} />
        <circle cx="60" cy="73" r="4.5" fill={INK} />
      </g>
    </>
  ),
  overheat: (
    <>
      <path d="M18 66 A42 42 0 0 1 102 66 Z" fill={INK} />
      <path d="M27 62 A33 33 0 0 1 72 31" stroke={BLUE} strokeWidth="6" fill="none" />
      <path d="M76 33 A33 33 0 0 1 93 62" stroke={RED} strokeWidth="6" fill="none" />
      <g className="a f-needle"><path d="M58 60 L60 34 L62 60Z" fill={PALE} /></g>
      <circle cx="60" cy="61" r="6" fill={YELLOW} />
      <Puffs x={92} y={20} fill="#ffffff" />
    </>
  ),
  brakes: (
    <>
      <g className="a f-spin">
        <circle cx="56" cy="48" r="35" fill={STEEL} />
        <circle cx="56" cy="48" r="29" fill="#c9d2da" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <circle key={a} cx="56" cy="25" r="2.4" fill={INK} transform={`rotate(${a} 56 48)`} />)}
        <circle cx="56" cy="48" r="13" fill={INK} />
        {[0, 90, 180, 270].map((a) => <circle key={a} cx="56" cy="40" r="1.8" fill={PALE} transform={`rotate(${a} 56 48)`} />)}
      </g>
      <path d="M76 22 h14 a8 8 0 0 1 8 8 v36 a8 8 0 0 1 -8 8 h-14 a30 30 0 0 0 0 -52Z" fill={RED} />
      <g stroke={YELLOW} strokeWidth="3" strokeLinecap="round">
        <path className="a f-blink" d="M72 80 l7 7" /><path className="a f-blink" d="M62 85 l2 8" style={{ animationDelay: '-0.4s' }} /><path className="a f-blink" d="M82 74 l9 4" style={{ animationDelay: '-0.7s' }} />
      </g>
    </>
  ),
  light: (
    <>
      <rect x="12" y="14" width="96" height="66" rx="12" fill={INK} />
      <g className="a f-blink" fill="none" stroke={YELLOW} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
        <path d="M40 38h12v-6h18v6h7l6 7h6v18h-6l-7 6H48l-8-8z" />
        <path d="M40 46h-9v14M61 32v-6M53 26h16" />
        <path d="M63 43l-7 9h8l-6 9" />
      </g>
    </>
  ),
  tyre: (
    <>
      <rect x="8" y="80" width="104" height="5" rx="2.5" fill={STEEL} />
      <g className="a f-sag"><Wheel cx={56} cy={48} r={33} /><path d="M27 66 q29 26 58 0 l5 9 q0 6 -7 6 H29 q-7 0 -7-6z" fill={INK} /></g>
      <path d="M88 62 l12 -8" stroke={RED} strokeWidth="4" strokeLinecap="round" />
      <path d="M97 48 l6 9" stroke={RED} strokeWidth="4" strokeLinecap="round" />
      <path className="a f-hiss" d="M94 70 h14" stroke={BLUE} strokeWidth="3" strokeLinecap="round" />
      <path className="a f-hiss" d="M92 76 h10" stroke={BLUE} strokeWidth="3" strokeLinecap="round" style={{ animationDelay: '-0.35s' }} />
    </>
  ),
  pulls: (
    <>
      <g className="a f-wobble">
        <circle cx="60" cy="46" r="33" fill="none" stroke={INK} strokeWidth="8" />
        <path d="M30 42 h60 l-8 11 H70 l-4 22 H54 l-4 -22 H38z" fill={INK} />
        <circle cx="60" cy="48" r="8" fill={YELLOW} />
      </g>
      <path className="a f-hiss" d="M104 30 q8 16 0 32" stroke={RED} strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <path className="a f-hiss" d="M16 30 q-8 16 0 32" stroke={RED} strokeWidth="3.5" fill="none" strokeLinecap="round" style={{ animationDelay: '-0.35s' }} />
    </>
  ),
  electrics: (
    <>
      <path d="M22 20 h26 a28 28 0 0 1 0 56 H22 a10 10 0 0 1 -10 -10 V30 a10 10 0 0 1 10 -10z" fill={INK} />
      <path d="M30 28 h18 a20 20 0 0 1 0 40 H30z" fill="#d3dae0" />
      <circle cx="44" cy="48" r="8" fill={YELLOW} />
      <g className="a f-blink" stroke={YELLOW} strokeWidth="5" strokeLinecap="round"><path d="M84 30 h20M88 48 h22M84 66 h20" /></g>
    </>
  ),
  fuel: (
    <>
      <rect x="24" y="12" width="46" height="70" rx="6" fill={RED} />
      <rect x="31" y="20" width="32" height="22" rx="3" fill={PALE} />
      <rect className="a f-charge" x="34" y="26" width="26" height="10" rx="2" fill={INK} />
      <path d="M47 50 q10 13 0 20 q-10 -7 0 -20z" fill={YELLOW} />
      <path d="M70 34 h8 v32 a7 7 0 0 0 14 0 V36 l-10 -12" stroke={INK} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="18" y="80" width="58" height="6" rx="3" fill={INK} />
    </>
  ),
  tow: (
    <>
      <path d="M52 52 L92 22" stroke={INK} strokeWidth="6" strokeLinecap="round" />
      <path d="M92 22 v20" stroke={STEEL} strokeWidth="3" />
      <path className="a f-sag" d="M92 42 q8 2 4 9 q-5 5 -9 -1" stroke={RED} strokeWidth="4" fill="none" strokeLinecap="round" />
      <path d="M8 72 V46 q0 -4 4 -4 h16 l12 14 h66 v16z" fill={YELLOW} />
      <path d="M14 48 h12 l8 9 H14z" fill={INK} />
      <rect className="a f-blink" x="18" y="35" width="10" height="7" rx="2" fill="#ff6b00" />
      <Wheel cx={28} cy={73} r={11} /><Wheel cx={88} cy={73} r={11} />
    </>
  ),
  smoke: (
    <>
      <Puffs x={42} y={26} />
      <path d="M8 74 V60 l10 -8 24 -4 14 -16 h32 l14 18 8 4 v20z" fill={BLUE} />
      <path d="M60 36 h11 v12 H48z M75 36 h11 l10 12 H75z" fill="#cfe0ff" />
      <path d="M40 48 L22 30 16 33 20 51z" fill="#1749d1" />
      <rect x="8" y="58" width="8" height="6" rx="2" fill={YELLOW} />
      <Wheel cx={32} cy={74} r={11} /><Wheel cx={90} cy={74} r={11} />
    </>
  ),
};

const FaultArt = ({ id, live = false }) => (
  <svg viewBox="0 0 120 94" className={`fault ${live ? 'is-live' : ''}`} aria-hidden="true" focusable="false">{ART[id]}</svg>
);

export default FaultArt;
