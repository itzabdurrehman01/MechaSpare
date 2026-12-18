// src/pages/HomePage.js

import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ShieldCheck, BadgeCheck, Wallet, MapPin, Wrench, Star, Navigation, CheckCircle2, ArrowUpRight,
} from "lucide-react";
import Wheel3D from "../components/Home/Wheel3D";
import { sparePartsService } from "../services/sparePartsService";
import "./HomePage.scss";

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
  const screens = [
    <div className="preview-screen" key="0">
      <div className="preview-field"><MapPin size={16} /> F-8 Markaz, Islamabad</div>
      <div className="preview-field"><Wrench size={16} /> Toyota Corolla 2018</div>
      <div className="preview-note">"Car won't start, battery seems dead."</div>
      <div className="preview-offer-input"><span>Your offer</span><strong>{pkr(1500)}</strong></div>
      <div className="preview-btn">Request a mechanic</div>
    </div>,
    <div className="preview-screen" key="1">
      <p className="preview-caption">3 mechanics responded</p>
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
              <span>{o.km} km</span>
              <span>{o.eta} min away</span>
            </span>
          </div>
          <b>{pkr(o.price)}</b>
        </motion.div>
      ))}
    </div>,
    <div className="preview-screen preview-screen--map" key="2">
      <svg viewBox="0 0 260 200" className="preview-map" role="img" aria-label="Map with the mechanic's route">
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
      <div className="preview-eta"><Navigation size={16} /> Zain is 6 min away</div>
    </div>,
    <div className="preview-screen" key="3">
      <div className="preview-done"><CheckCircle2 size={36} /></div>
      <p className="preview-caption">Job completed</p>
      <div className="preview-offer-input"><span>Agreed price</span><strong>{pkr(1800)}</strong></div>
      <div className="preview-stars">{[1, 2, 3, 4, 5].map((s) => <Star key={s} size={22} />)}</div>
      <div className="preview-btn">Pay {pkr(1800)}</div>
    </div>,
  ];

  return (
    <div className="phone">
      <div className="phone__notch" />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          className="phone__content"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.2 }}
        >
          {screens[step]}
        </motion.div>
      </AnimatePresence>
    </div>
  );
};

const HomePage = () => {
  const [step, setStep] = useState(0);
  const [parts, setParts] = useState([]);

  useEffect(() => {
    let alive = true;
    sparePartsService.getFeaturedParts()
      .then((list) => { if (alive) setParts(list.slice(0, 4)); })
      .catch(() => { /* the section simply hides */ });
    return () => { alive = false; };
  }, []);

  return (
    <div className="home">
      {/* ---------------- Hero ---------------- */}
      <section className="hero">
        <div className="hero__inner">
          <div className="hero__copy">
            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            >
              Broken down? Get a mechanic to you, fast.
            </motion.h1>
            <motion.p
              className="hero__lead"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            >
              Tell us where you are and what's wrong. Verified mechanics nearby send you a price,
              you pick one, and you can watch them arrive on the map.
            </motion.p>
            <motion.div
              className="hero__actions"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.16, ease: [0.22, 1, 0.36, 1] }}
            >
              <Link to="/request-service" className="btn-road btn-road--primary">Request a mechanic</Link>
              <Link to="/spare-parts" className="btn-road btn-road--ghost">Shop spare parts</Link>
            </motion.div>
            <ul className="hero__facts">
              <li><BadgeCheck size={18} /> Every mechanic is checked by our team</li>
              <li><Wallet size={18} /> Price agreed before work starts</li>
              <li><ShieldCheck size={18} /> Pay cash or online when it's fixed</li>
            </ul>
          </div>
          <div className="hero__visual">
            <Wheel3D />
          </div>
        </div>
      </section>
      <div className="hazard-band" role="presentation" />

      {/* ---------------- How it works ---------------- */}
      <section className="flow">
        <div className="flow__inner">
          <div className="flow__intro">
            <h2>How a call-out works</h2>
            <p>From a dead battery on the roadside to paid and done, in four steps.</p>
          </div>
          <div className="flow__grid">
            <ol className="flow__steps">
              {STEPS.map((s, i) => (
                <li key={s.title}>
                  <button
                    type="button"
                    className={`flow__step ${step === i ? 'is-active' : ''}`}
                    onClick={() => setStep(i)}
                    aria-pressed={step === i}
                  >
                    <span className="flow__num">{i + 1}</span>
                    <span className="flow__text">
                      <strong>{s.title}</strong>
                      <span>{s.body}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            <div className="flow__preview">
              <StepPreview step={step} />
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- Parts ---------------- */}
      {parts.length > 0 && (
        <section className="parts">
          <div className="parts__inner">
            <div className="parts__head">
              <div>
                <h2>Spare parts, delivered</h2>
                <p>Genuine parts for the cars on Pakistani roads. Cash on delivery.</p>
              </div>
              <Link to="/spare-parts" className="parts__all">Browse all parts <ArrowUpRight size={18} /></Link>
            </div>
            <div className="parts__row">
              {parts.map((p) => (
                <Link key={p.id} to={`/spare-parts/${p.id}`} className="part-tile">
                  <div className="part-tile__img"><img src={p.image} alt="" loading="lazy" decoding="async" /></div>
                  <span className="part-tile__cat">{p.category}</span>
                  <strong className="part-tile__name">{p.name}</strong>
                  <span className="part-tile__price">{pkr(p.price)}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ---------------- Mechanics ---------------- */}
      <section className="join">
        <div className="join__inner">
          <div>
            <h2>Are you a mechanic?</h2>
            <p>
              Get job requests from drivers near you, set your own price, and track your earnings
              in one place.
            </p>
          </div>
          <Link to="/auth" className="btn-road btn-road--primary">Join as a mechanic</Link>
        </div>
      </section>
    </div>
  );
};

export default HomePage;
