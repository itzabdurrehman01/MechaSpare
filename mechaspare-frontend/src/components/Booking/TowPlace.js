// src/components/Booking/TowPlace.js
// Where the tow truck should take the car: a searched address.
import React from 'react';
import { Flag, X } from 'lucide-react';
import PlaceSearch from './PlaceSearch';
import { useT } from '../../i18n';

const TowPlace = ({ value, onChange }) => {
  const t = useT();
  if (!value) return <PlaceSearch label={t('Where should the car go?')} onPick={(r) => onChange({ coordinates: r.coordinates, address: r.address })} />;
  return (
    <div className="book__where book__tow-to">
      <Flag size={18} />
      <div><span className="book__label">{t('Take the car to')}</span><strong>{value.address}</strong></div>
      <button type="button" onClick={() => onChange(null)} aria-label={t('Choose another place')}><X size={17} /></button>
    </div>
  );
};

export default TowPlace;
