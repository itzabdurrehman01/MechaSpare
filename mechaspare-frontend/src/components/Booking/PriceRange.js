// src/components/Booking/PriceRange.js
// Lowest, fair and highest price for a job in this area, with the offer on it.
import React from 'react';
import { pkr } from '../../services/bookingService';
import { useT } from '../../i18n';
import './PriceRange.scss';

const PriceRange = ({ range, offer, limited, onPick }) => {
  const t = useT();
  const { min, fair, max, seen } = range;
  const place = (v) => `${Math.min(100, Math.max(0, ((v - min) / Math.max(1, max - min)) * 100))}%`;
  const low = offer >= min && offer < min + (fair - min) * 0.5;
  return (
    <div className="range">
      <p className="range__fair">
        <span>{t('Fair price here')} <strong>{pkr(fair)}</strong></span>
        {Number(offer) !== fair && <button type="button" onClick={() => onPick(fair)}>{t('Use the fair price')}</button>}
      </p>
      <div className="range__track" style={{ '--at': place(offer), '--fair': place(fair) }}>
        <input type="range" min={min} max={max} step={50} value={Math.min(max, Math.max(min, Number(offer) || min))}
          aria-label={t('Choose your offer')} aria-valuetext={pkr(offer)} onChange={(e) => onPick(Number(e.target.value))} />
      </div>
      <p className="range__ends"><span>{t('Lowest')} <b>{pkr(min)}</b></span><span>{t('Highest')} <b>{pkr(max)}</b></span></p>
      {limited && (offer < min || offer > max)
        ? <p className="range__note is-out" role="alert">{t('Offers for this job here are between {min} and {max}.', { min: pkr(min), max: pkr(max) })}</p>
        : <p className="range__note">{low && <>{t('Your offer is lower than usual, so it may take longer.')} </>}{seen >= 5 ? t('Based on {n} real prices near you.', { n: seen }) : t('An estimate from prices in your city. It improves as more jobs are done near you.')}</p>}
    </div>
  );
};

export default PriceRange;
