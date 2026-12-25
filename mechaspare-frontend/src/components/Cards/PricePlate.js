// src/components/Cards/PricePlate.js
// A price on a yellow vehicle number plate. Used wherever money is the point:
// parts, mechanic offers, typical repair costs.
import React from 'react';
import { useT } from '../../i18n';

const n = (v) => Math.round(Number(v) || 0).toLocaleString('en-PK');

const PricePlate = ({ value, to, size = 'md', className = '' }) => {
  const t = useT();
  return (
  <span className={`plate plate--${size} ${className}`} dir="ltr">
    <span className="plate__cur">{t('PKR')}</span> {n(value)}{to ? ` – ${n(to)}` : ''}
  </span>
);
};

export default PricePlate;
