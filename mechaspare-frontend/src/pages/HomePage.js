// src/pages/HomePage.js

import React, { Suspense, lazy, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ShieldCheck, BadgeCheck, Wallet, MapPin, Wrench, Star, Navigation, CheckCircle2, ArrowUpRight,
} from "lucide-react";
import Wheel3D from "../components/Home/Wheel3D";
import Reveal from "../components/Motion/Reveal";
import Tilt from "../components/Motion/Tilt";
import PartsCarousel3D from "../components/Home/PartsCarousel3D";
import ProblemCards from "../components/Home/ProblemCards";
import CategoryTiles from "../components/Cards/CategoryTiles";
import PricePlate from "../components/Cards/PricePlate";
import RoadSign, { AllCitiesSign } from "../components/Cards/RoadSign";
import { CITIES } from "../data/cities";

import { sparePartsService } from "../services/sparePartsService";
import "./HomePage.scss";
import { useT } from '../i18n';

// The WebGL scene (three.js) is split into its own chunk and only fetched here.
const CityScene = lazy(() => import("../components/Home/CityScene"));
const hasWebGL = () => {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch { return false; }
};

// The call-out flow really is a sequence, so the steps are numbered.
const STEPS = [
  {
    title: "Tell us what's wrong",
    body: "Share your location, your car and the problem, and say what you'd like to pay.",
  },
  {
    title: "Pick an offer",
    body: "Verified mechanics nearby send their price. You choose who comes.",
  },
  {
    title: "Watch them arrive",
    body: "Follow your mechanic on the map and chat while they're on the way.",
  },
  {
    title: "Pay when it's fixed",
    body: "Pay cash or online once the job is done, then rate the work.",
  },
];

const OFFERS = [
  { name: "Zain Ahmed", rating: 4.8, km: 1.2, price: 1800, eta: 6 },
  { name: "Bilal Hussain", rating: 4.6, km: 2.9, price: 1500, eta: 11 },
  { name: "Hamza Tariq", rating: 4.9, km: 4.1, price: 2200, eta: 14 },
];

const pkr = (n) => `PKR ${Number(n).toLocaleString('en-PK')}`;

// Small phone-style preview that changes with the selected step.
const StepPreview = ({ step }) => {
  const t = useT();
  const screens = [
    <div className="preview-screen" key="0">
      <div className="preview-field"><MapPin size={16} />{' '}{t('F-8 Markaz, Islamabad')}</div>
      <div className="preview-field"><Wrench size={16} />{' '}{t('Toyota Corolla 2018')}</div>
      <div className="preview-note">{t('"Car won\'t start, battery seems dead."')}</div>
      <div className="preview-offer-input"><span>{t('Your offer')}</span><strong>{pkr(1500)}</strong></div>
      <div className="preview-btn">{t('Request a mechanic')}</div>
    </div>,
    <div className="preview-screen" key="1">
      <p className="preview-caption">{t('3 mechanics responded')}</p>
      {OFFERS.map((o, i) => (
        <motion.div
          className={`preview-offer ${i === 0 ? 'is-picked' : ''}`}
          key={o.name}
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.08 * i, duration: 0.25 }}
        >
          <div>
            <strong>{o.name}</strong>
            <span className="preview-meta">
              <span><Star size={12} /> {o.rating}</span>
              <span>{t('{km} km', { km: o.km })}</span>
              <span>{t('{eta} min away', { eta: o.eta })}</span>
            </span>
          </div>
          <PricePlate value={o.price} size="sm" />
        </motion.div>
      ))}
    </div>,
    <div className="preview-screen preview-screen--map" key="2">
      <svg viewBox="0 0 260 200" className="preview-map" role="img" aria-label={t('Map with the mechanic\'s route')}>
        <path d="M0 150 H260 M0 60 H260 M70 0 V200 M190 0 V200" className="road" />
        <path d="M70 180 V60 H190 V30" className="route" />
        <circle cx="190" cy="30" r="8" className="you" />
        <motion.circle
          r="7"
          className="mech"
          initial={{ cx: 70, cy: 180 }}
          animate={{ cx: [70, 70, 190], cy: [180, 60, 60] }}
          transition={{ duration: 3.2, ease: "easeInOut", repeat: Infinity, repeatDelay: 0.6 }}
        />
      </svg>
      <div className="preview-eta"><Navigation size={16} />{' '}{t('Zain is 6 min away')}</div>
    </div>,
    <div className="preview-screen" key="3">
      <div className="preview-done"><CheckCircle2 size={36} /></div>
      <p className="preview-caption">{t('Job completed')}</p>
      <div className="preview-offer-input"><span>{t('Agreed price')}</span><strong>{pkr(1800)}</strong></div>
      <div className="preview-stars">{[1, 2, 3, 4, 5].map((s) => <Star key={s} size={22} />)}</div>
      <div className="preview-btn">{t('Pay {pkr}', { pkr: pkr(1800) })}</div>
    </div>,
  ];

  return (
    <div className="phone" dir="ltr">
      <div className="phone__notch" />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          className="phone__content"
          initial={{ opacity: 0, rotateY: -65, scale: 0.94 }}
          animate={{ opacity: 1, rotateY: 0, scale: 1 }}
          exit={{ opacity: 0, rotateY: 65, scale: 0.94 }}
          transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
          style={{ transformPerspective: 1000 }}
        >
          {screens[step]}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};

const HEADLINE_TEXT = "Broken down? Get a mechanic to you, fast.";

const HomePage = () => {
  const t = useT();
  const HEADLINE = t(HEADLINE_TEXT).split(' ');
  const [step, setStep] = useState(0);
  const [autoplay, setAutoplay] = useState(true);

  // Walk through the steps on its own until the visitor picks one.
  useEffect(() => {
    if (!autoplay || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const t = setInterval(() => setStep((s) => (s + 1) % STEPS.length), 4200);
    return () => clearInterval(t);
  }, [autoplay]);
  const [parts, setParts] = useState([]);
  const [webgl] = useState(hasWebGL);

  useEffect(() => {
    let alive = true;
    sparePartsService.getSpareParts({ limit: 16, sortBy: 'rating' })
      .then((data) => { if (alive) setParts((data.spareParts || []).filter((p) => p.stock > 0)); })
      .catch(() => { /* the section simply hides */ });
    return () => { alive = false; };
  }, []);

  return (
    <div className="home">
      {/* ---------------- Hero ---------------- */}
      <section className="hero" onPointerMove={(e) => {
        // Headline leans towards the pointer (CSS variables, no re-render).
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--hx', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
        e.currentTarget.style.setProperty('--hy', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
      }} onPointerLeave={(e) => { e.currentTarget.style.setProperty('--hx', 0); e.currentTarget.style.setProperty('--hy', 0); }}>
        <div className="hero__inner">
          <div className="hero__copy">
            <h1 aria-label={HEADLINE.join(" ")}>
              {HEADLINE.map((w, i) => (
                <React.Fragment key={i}>
                <motion.span
                  className="hero__word"
                  aria-hidden="true"
                  initial={{ opacity: 0, y: "0.6em", rotateX: -60 }}
                  animate={{ opacity: 1, y: 0, rotateX: 0 }}
                  transition={{ duration: 0.6, delay: 0.05 + i * 0.06, ease: [0.22, 1, 0.36, 1] }}
                >
                  {w}
                </motion.span>{" "}
                </React.Fragment>
              ))}
            </h1>
            <motion.p
              className="hero__lead"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            >
              {t("Tell us where you are and what's wrong. Verified mechanics nearby send you a price, you pick one, and you can watch them arrive on the map.")}
            </motion.p>
            <motion.div
              className="hero__actions"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
            >
              <Link to="/request-service" className="btn-road btn-road--primary">{t('Request a mechanic')}</Link>
              <Link to="/spare-parts" className="btn-road btn-road--ghost">{t('Shop spare parts')}</Link>
            </motion.div>
            <ul className="hero__facts">
              <li><BadgeCheck size={18} /> {t('Every mechanic is checked by our team')}</li>
              <li><Wallet size={18} /> {t('Price agreed before work starts')}</li>
              <li><ShieldCheck size={18} /> {t("Pay cash or online when it's fixed")}</li>
            </ul>
          </div>
          <div className="hero__visual">
            {webgl ? (
              <Suspense fallback={<div className="hero__scene-loading"><Wheel3D /></div>}>
                <CityScene className="hero__scene" />
              </Suspense>
            ) : (
              <Wheel3D />
            )}
          </div>
        </div>
      </section>
      <div className="hazard-band" role="presentation" />

      {/* ---------------- What's wrong ---------------- */}
      <section className="trouble">
        <div className="trouble__inner">
          <Reveal className="sec-head">
            <div>
              <h2>{t('What’s your car doing?')}</h2>
              <p>{t('See if it’s safe to drive and what it usually costs, before you call anyone.')}</p>
            </div>
            <Link to="/smart-diagnostics" className="sec-head__link">{t('Check any symptom')} <ArrowUpRight size={18} /></Link>
          </Reveal>
          <ProblemCards />
        </div>
      </section>

      {/* ---------------- How it works ---------------- */}
      <section className="flow">
        <div className="flow__inner">
          <Reveal className="flow__intro">
            <h2>{t('How a call-out works')}</h2>
            <p>{t('From a dead battery on the roadside to paid and done, in four steps.')}</p>
          </Reveal>
          <Reveal className="flow__grid" delay={0.1}>
            <ol className="flow__steps">
              {STEPS.map((s, i) => (
                <li key={s.title}>
                  <button
                    type="button"
                    className={`flow__step ${step === i ? 'is-active' : ''}`}
                    onClick={() => { setStep(i); setAutoplay(false); }}
                    aria-pressed={step === i}
                  >
                    <span className="flow__num">
                      {i + 1}
                      {step === i && (
                        <motion.span layoutId="flow-car" className="flow__car" transition={{ type: 'spring', stiffness: 170, damping: 22 }} aria-hidden="true">
                          <svg viewBox="0 0 24 40"><rect x="1" y="1" width="22" height="38" rx="7" fill="#f2b705" /><rect x="4" y="10" width="16" height="8" rx="2.5" fill="#1c2127" /><rect x="5" y="28" width="14" height="5" rx="2" fill="#1c2127" /><rect x="8" y="20.5" width="8" height="4" rx="1.5" fill="#ff6b00" /></svg>
                        </motion.span>
                      )}
                    </span>
                    {step === i && autoplay && <span className="flow__timer" aria-hidden="true" />}
                    <span className="flow__text">
                      <strong>{t(s.title)}</strong>
                      <span>{t(s.body)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            <div className="flow__preview">
              <Tilt max={6} className="flow__phone-tilt"><StepPreview step={step} /></Tilt>
            </div>
          </Reveal>
        </div>
      </section>

      {/* ---------------- Parts ---------------- */}
      {parts.length > 0 && (
        <section className="parts">
          <div className="parts__inner">
            <Reveal className="sec-head">
              <div>
                <h2>{t('Spare parts, delivered')}</h2>
                <p>{t('Genuine parts for the cars on Pakistani roads. Cash on delivery.')}</p>
              </div>
              <Link to="/spare-parts" className="sec-head__link">{t('Browse all parts')} <ArrowUpRight size={18} /></Link>
            </Reveal>
            <CategoryTiles />
            <PartsCarousel3D parts={parts} />
          </div>
        </section>
      )}

      {/* ---------------- Cities ---------------- */}
      <section className="cities">
        <div className="cities__inner">
          <Reveal className="sec-head">
            <div>
              <h2>{t('Mechanics in your city')}</h2>
              <p>{t('Pick a city to see the areas and jobs covered.')}</p>
            </div>
          </Reveal>
          <ul className="signs">{CITIES.map((c) => <li key={c.slug}><RoadSign city={c} /></li>)}
            <li><AllCitiesSign label={t('All cities')} note={t('Areas and services, city by city')} /></li>
          </ul>
        </div>
      </section>

      {/* ---------------- Mechanics ---------------- */}
      <section className="join">
        <Reveal className="join__inner">
          <div>
            <h2>{t('Are you a mechanic?')}</h2>
            <p>
              {t("Get job requests from drivers near you, set your own price, and track your earnings in one place.")}
            </p>
          </div>
          <div className="join__side">
            <div className="join__wheel"><Wheel3D /></div>
            <Link to="/become-a-mechanic" className="btn-road btn-road--primary">{t('Join as a mechanic')}</Link>
          </div>
        </Reveal>
      </section>
    </div>
  );
};

export default HomePage;
