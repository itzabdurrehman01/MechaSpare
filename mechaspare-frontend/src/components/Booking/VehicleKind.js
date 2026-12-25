// src/components/Booking/VehicleKind.js — what kind of vehicle it is, and what it runs on.
import React from 'react';
import { FUELS, VEHICLE_TYPES } from '../../config/requests';
import { useT } from '../../i18n';

const VehicleKind = ({ value, onChange }) => {
  const t = useT();
  return (
    <>
      <select aria-label={t('Type of vehicle')} value={value.type || 'car'} onChange={(e) => onChange({ ...value, type: e.target.value })}>
        {VEHICLE_TYPES.map(([id, label]) => <option key={id} value={id}>{t(label)}</option>)}
      </select>
      <select aria-label={t('Fuel')} value={value.fuel || ''} onChange={(e) => onChange({ ...value, fuel: e.target.value })}>
        <option value="">{t('Fuel (optional)')}</option>
        {FUELS.map(([id, label]) => <option key={id} value={id}>{t(label)}</option>)}
      </select>
    </>
  );
};

export default VehicleKind;
