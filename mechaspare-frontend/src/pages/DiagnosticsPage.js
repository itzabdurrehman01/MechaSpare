// src/pages/DiagnosticsPage.js
//
// Symptom checker: pick what the car is doing and get likely causes, safe
// checks you can do yourself, whether it's OK to drive, a typical price, and
// one tap to book a mechanic for it.

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertOctagon, AlertTriangle, CheckCircle2, Wrench, Package } from 'lucide-react';
import './InfoPages.scss';
import './DiagnosticsPage.scss';

// `problem` matches the ids on the request page; `category` the shop filter.
const SYMPTOMS = [
  {
    id: 'clicks', label: "Won't start, just clicks", problem: 'battery', category: 'Electrical', urgency: 'stop', price: [800, 1800],
    causes: ['Flat or weak battery', 'Loose or corroded battery terminals', 'Faulty starter motor'],
    checks: ['Do the dashboard lights look dim? That usually means the battery.', 'Look for white or green crust on the battery terminals.', 'Ask someone nearby for a jump start if you have cables.'],
  },
  {
    id: 'cranks', label: 'Engine turns over but won’t start', problem: 'nostart', category: 'Engine', urgency: 'stop', price: [1500, 4000],
    causes: ['Out of fuel or a faulty fuel pump', 'Blocked fuel filter', 'Ignition or spark plug fault'],
    checks: ['Check the fuel gauge, it can be wrong near empty.', 'Listen for a short hum from the fuel tank when you turn the key on.', "Don't keep cranking for more than 10 seconds at a time."],
  },
  {
    id: 'overheat', label: 'Overheating / temperature high', problem: 'overheat', category: 'Engine', urgency: 'stop', price: [1500, 6000],
    causes: ['Low coolant or a leak', 'Radiator fan not working', 'Stuck thermostat or failing water pump'],
    checks: ['Pull over and switch off the engine.', 'Never open the radiator cap while hot. Wait 30 minutes.', 'Look under the car for green or orange liquid.'],
  },
  {
    id: 'brakes', label: 'Brakes squeal or grind', problem: 'brakes', category: 'Brakes', urgency: 'careful', price: [1500, 5000],
    causes: ['Worn brake pads', 'Scored or warped brake discs', 'Low brake fluid'],
    checks: ['A grinding metal sound means the pads are gone. Drive slowly and only to a mechanic.', 'Check the brake fluid level under the bonnet.'],
  },
  {
    id: 'light', label: 'Engine warning light is on', problem: 'engine', category: 'Engine', urgency: 'careful', price: [1000, 3500],
    causes: ['Loose fuel cap', 'Faulty oxygen or other sensor', 'Misfire or ignition problem'],
    checks: ['Tighten the fuel cap and drive normally for a day.', 'If the light is flashing, stop driving. That means a serious misfire.'],
  },
  {
    id: 'tyre', label: 'Flat or low tyre', problem: 'tyre', category: 'Tyres', urgency: 'stop', price: [500, 1500],
    causes: ['Puncture from a nail or screw', 'Damaged valve', 'Bent rim'],
    checks: ["Don't drive on a flat. It can ruin the rim.", 'Fit the spare if you have one and it’s safe to do so.', 'Pull well off the road and switch on hazard lights.'],
  },
  {
    id: 'pulls', label: 'Steering pulls or car vibrates', problem: 'other', category: 'Suspension', urgency: 'careful', price: [1200, 4500],
    causes: ['Wheel alignment or balancing out', 'Uneven tyre pressure', 'Worn suspension parts'],
    checks: ['Check all four tyre pressures.', 'Notice if the vibration changes with speed or when braking.'],
  },
  {
    id: 'electrics', label: 'Lights, AC or windows not working', problem: 'electrical', category: 'Electrical', urgency: 'later', price: [800, 3000],
    causes: ['Blown fuse', 'Faulty relay or switch', 'Low AC gas (for AC only)'],
    checks: ['Check the fuse box. The cover usually shows which fuse is which.'],
  },
  {
    id: 'smoke', label: 'Smoke from the bonnet', problem: 'overheat', category: 'Engine', urgency: 'stop', price: [1500, 8000],
    causes: ['Coolant leaking onto the hot engine (white, sweet smell)', 'Oil leak (blue-grey, burning smell)', 'Electrical fault (sharp burning plastic smell)'],
    checks: ['Stop, switch off and get out of the car.', 'Don’t open the bonnet if you see flames. Call 1122.'],
  },
];

const URGENCY = {
  stop: { icon: AlertOctagon, label: 'Don’t drive it', text: 'Get help where you are. Driving could cause more damage or be unsafe.' },
  careful: { icon: AlertTriangle, label: 'Drive carefully, get it checked soon', text: 'It’s usually OK to drive slowly to a mechanic, but don’t leave it.' },
  later: { icon: CheckCircle2, label: 'Safe to drive', text: 'Not urgent. Book a mechanic when it suits you.' },
};

const pkr = (n) => `PKR ${n.toLocaleString('en-PK')}`;

const DiagnosticsPage = () => {
  const [picked, setPicked] = useState(null);
  const s = SYMPTOMS.find((x) => x.id === picked);
  const urgency = s && URGENCY[s.urgency];

  return (
    <div className="diag">
      <header className="page-head">
        <h1>What’s your car doing?</h1>
        <p>Pick the closest match. We’ll tell you what it usually is, whether it’s safe to drive, and what it typically costs to fix.</p>
      </header>

      <div className="diag__layout">
        <div className="diag__symptoms" role="radiogroup" aria-label="Symptoms">
          {SYMPTOMS.map((x) => (
            <button
              type="button"
              key={x.id}
              role="radio"
              aria-checked={picked === x.id}
              className={`diag__symptom ${picked === x.id ? 'is-on' : ''}`}
              onClick={() => setPicked(x.id)}
            >
              {x.label}
            </button>
          ))}
        </div>

        <div className="diag__result" aria-live="polite">
          <AnimatePresence mode="wait">
            {!s ? (
              <motion.div key="empty" className="empty-state" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <Wrench className="empty-icon" />
                <h3>Choose a symptom</h3>
                <p>Your result appears here.</p>
              </motion.div>
            ) : (
              <motion.div
                key={s.id}
                className="diag__card"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.2 }}
              >
                <div className={`diag__urgency diag__urgency--${s.urgency}`}>
                  <urgency.icon size={22} />
                  <div><strong>{urgency.label}</strong><span>{urgency.text}</span></div>
                </div>

                <h2>{s.label}</h2>

                <h3>Usually caused by</h3>
                <ol className="diag__list">{s.causes.map((c) => <li key={c}>{c}</li>)}</ol>

                <h3>What you can check</h3>
                <ul className="diag__list diag__list--checks">{s.checks.map((c) => <li key={c}>{c}</li>)}</ul>

                <p className="diag__price">Typical cost to fix: <strong>{pkr(s.price[0])} – {pkr(s.price[1])}</strong>, plus parts if needed.</p>

                <div className="diag__actions">
                  <Link to="/request-service" state={{ problem: s.problem }} className="info-cta"><Wrench size={18} /> Get a mechanic for this</Link>
                  <Link to={`/spare-parts?category=${s.category}`} className="diag__parts"><Package size={18} /> {s.category} parts</Link>
                </div>
                <p className="diag__note">This is general guidance, not a diagnosis. A mechanic will confirm the cause on site.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

export default DiagnosticsPage;
