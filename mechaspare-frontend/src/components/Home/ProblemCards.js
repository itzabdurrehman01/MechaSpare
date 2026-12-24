// src/components/Home/ProblemCards.js
//
// "What's it doing?" A row of tall cards; the one you point at or tap opens up
// with the drawing running, whether it's safe to drive, and the usual cost.
// The facts come from the same data as the symptom checker.

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Wrench } from 'lucide-react';
import { SYMPTOMS, URGENCY } from '../../data/symptoms';
import FaultArt from '../Cards/FaultArt';
import PricePlate from '../Cards/PricePlate';
import { useT } from '../../i18n';
import './ProblemCards.scss';

const PICKS = [
  ['clicks', 'Won’t start'], ['tyre', 'Flat tyre'], ['overheat', 'Overheating'],
  ['brakes', 'Brake noise'], ['light', 'Warning light'], ['smoke', 'Smoke'],
].map(([id, name]) => ({ ...SYMPTOMS.find((s) => s.id === id), name }));

const ProblemCards = () => {
  const t = useT();
  const [open, setOpen] = useState(PICKS[0].id);

  return (
    <ul className="pcards">
      {PICKS.map((p) => {
        const isOpen = open === p.id;
        const u = URGENCY[p.urgency];
        return (
          <li key={p.id} className={`pcard ${isOpen ? 'is-open is-live' : ''}`} data-fault={p.id}>
            <button
              type="button"
              className="pcard__head"
              aria-expanded={isOpen}
              aria-controls={`pcard-${p.id}`}
              onClick={() => setOpen(p.id)}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOpen(p.id); }}
            >
              <span className="pcard__art"><FaultArt id={p.id} /></span>
              <span className="pcard__name">{t(p.name)}</span>
            </button>
            <div className="pcard__more" id={`pcard-${p.id}`} inert={!isOpen}>
              <div className="pcard__inner">
                <p className={`pcard__drive pcard__drive--${p.urgency}`}><u.icon size={18} aria-hidden="true" /> {t(u.label)}</p>
                <p className="pcard__cause">{t('Usually:')} {t(p.causes[0])}</p>
                <div className="pcard__cost"><span>{t('Typical cost to fix')}</span><PricePlate value={p.price[0]} to={p.price[1]} size="sm" /></div>
                <Link to="/request-service" state={{ problem: p.problem }} className="pcard__cta"><Wrench size={17} aria-hidden="true" /> {t('Get this fixed')}</Link>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
};

export default ProblemCards;
