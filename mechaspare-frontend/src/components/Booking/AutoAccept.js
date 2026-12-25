// src/components/Booking/AutoAccept.js
import React from 'react';
import { pkr } from '../../services/bookingService';
import { useT } from '../../i18n';
import './Booking.scss';

const AutoAccept = ({ checked, onChange, price }) => {
  const t = useT();
  return (
    <label className="auto-accept">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <strong>{t('Book the first mechanic who accepts {price}', { price: pkr(price) })}</strong>
        <small>{t('Faster. You won’t be asked again. Other prices still come to you first.')}</small>
      </span>
    </label>
  );
};

export default AutoAccept;
