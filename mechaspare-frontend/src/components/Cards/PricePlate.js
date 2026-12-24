// src/components/Cards/PricePlate.js
// A price on a yellow vehicle number plate. Used wherever money is the point:
// parts, mechanic offers, typical repair costs.
import React from 'react';

const n = (v) => Math.round(Number(v) || 0).toLocaleString('en-PK');

const PricePlate = ({ value, to, size = 'md', className = '' }) => (
  <span className={`plate plate--${size} ${className}`} dir="ltr">
    <span className="plate__cur">PKR</span> {n(value)}{to ? ` – ${n(to)}` : ''}
  </span>
);

export default PricePlate;
