// src/components/Booking/PriceRange.js
// Lowest, fair and highest price for a job in this area, with the offer on it.
import React from 'react';
import { pkr } from '../../services/bookingService';
import { useT } from '../../i18n';
import './PriceRange.scss';
import './RequestExtras.scss';

const GOOD = 0.9; // of the fair price: answered as quickly as a full offer

const WHY = {
  night: 'It’s between 10 pm and 6 am, when fewer mechanics work.',
  demand: 'Many people near you need a mechanic right now.',
  vehicle: 'This type of vehicle takes more work.',
};

/** Green when mechanics will likely say yes, orange when it may take longer. */
export const PriceSignal = ({ offer, fair }) => {
  const t = useT();
  if (!fair || !offer) return null;
  const good = offer >= fair * GOOD;
  return <p className={`signal ${good ? 'is-good' : 'is-low'}`} role="status">{good ? t('Good offer. Mechanics usually answer this quickly.') : t('Low offer. It’s below what most mechanics take here, so you may wait longer.')}</p>;
};

const PriceRange = ({ range, offer, limited, onPick }) => {
  const t = useT();
  const { min, fair, max, seen, factor = 1, why = [] } = range;
  const place = (v) => `${Math.min(100, Math.max(0, ((v - min) / Math.max(1, max - min)) * 100))}%`;
  const out = limited && (offer < min || offer > max);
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
      {out
        ? <p className="range__note is-out" role="alert">{t('Offers for this job here are between {min} and {max}.', { min: pkr(min), max: pkr(max) })}</p>
        : <PriceSignal offer={Number(offer)} fair={fair} />}
      {factor > 1 && why.length > 0 && (
        <details className="why-higher">
          <summary>{t('Why is the price higher?')}</summary>
          <ul>{why.map((w) => <li key={w}>{t(WHY[w])}</li>)}</ul>
        </details>
      )}
      {!out && <p className="range__note">{seen >= 5 ? t('Based on {n} real prices near you.', { n: seen }) : t('An estimate from prices in your city. It improves as more jobs are done near you.')}</p>}
    </div>
  );
};

export default PriceRange;
