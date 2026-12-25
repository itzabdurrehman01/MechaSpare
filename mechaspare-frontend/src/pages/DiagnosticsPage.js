// src/pages/DiagnosticsPage.js
//
// Symptom checker: pick what the car is doing and get likely causes, safe
// checks you can do yourself, whether it's OK to drive, a typical price, and
// one tap to book a mechanic for it.

import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Wrench, Package } from 'lucide-react';
import { SYMPTOMS, URGENCY } from '../data/symptoms';
import FaultArt from '../components/Cards/FaultArt';
import PricePlate from '../components/Cards/PricePlate';
import './InfoPages.scss';
import './DiagnosticsPage.scss';
import '../components/Home/ProblemCards.scss';
import { useT } from '../i18n';

const DiagnosticsPage = () => {
  const t = useT();
  const [picked, setPicked] = useState(null);
  const s = SYMPTOMS.find((x) => x.id === picked);
  const urgency = s && URGENCY[s.urgency];
  const result = useRef(null);

  // On phones the answer opens below the cards, so bring it into view.
  useEffect(() => {
    if (picked && window.innerWidth <= 960) result.current?.scrollIntoView({ block: 'start' });
  }, [picked]);

  return (
    <div className="diag">
      <header className="page-head">
        <h1>{t('What’s your car doing?')}</h1>
        <p>{t('Pick the closest match. We’ll tell you what it usually is, whether it’s safe to drive, and what it typically costs to fix.')}</p>
      </header>

      <div className={`diag__layout ${s ? 'has-result' : ''}`}>
        <div className="diag__symptoms" role="radiogroup" aria-label={t('Symptoms')}>
          {SYMPTOMS.map((x) => (
            <motion.button
              layout="position"
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              type="button"
              key={x.id}
              role="radio"
              aria-checked={picked === x.id}
              data-fault={x.id}
              className={`diag__symptom fault-host ${picked === x.id ? 'is-on is-live' : ''}`}
              onClick={() => setPicked(x.id)}
            >
              <span className="diag__art"><FaultArt id={x.id} /></span>
              <span className="diag__label">{t(x.label)}</span>
            </motion.button>
          ))}
        </div>

        <div className="diag__result" aria-live="polite" ref={result}>
          <AnimatePresence mode="wait">
            {s && (
              <motion.div
                key={s.id}
                className="diag__card"
                initial={{ opacity: 0, x: 32 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              >
                <div className={`diag__urgency diag__urgency--${s.urgency}`}>
                  <urgency.icon size={22} />
                  <div><strong>{t(urgency.label)}</strong><span>{t(urgency.text)}</span></div>
                </div>

                <h2>{t(s.label)}</h2>

                <h3>{t('Usually caused by')}</h3>
                <ol className="diag__list">{s.causes.map((c) => <li key={c}>{t(c)}</li>)}</ol>

                <h3>{t('What you can check')}</h3>
                <ul className="diag__list diag__list--checks">{s.checks.map((c) => <li key={c}>{t(c)}</li>)}</ul>

                <p className="diag__price"><span>{t('Typical cost to fix, plus parts if needed')}</span><PricePlate value={s.price[0]} to={s.price[1]} /></p>

                <div className="diag__actions">
                  <Link to="/request-service" state={{ problem: s.problem }} className="info-cta"><Wrench size={18} />{' '}{t('Get a mechanic for this')}</Link>
                  <Link to={`/spare-parts?category=${s.category}`} className="diag__parts"><Package size={18} />{' '}{t('{category} parts', { category: t(s.category) })}</Link>
                </div>
                <p className="diag__note">{t('This is general guidance, not a diagnosis. A mechanic will confirm the cause on site.')}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
};

export default DiagnosticsPage;
