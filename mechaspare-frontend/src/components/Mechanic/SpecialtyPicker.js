// src/components/Mechanic/SpecialtyPicker.js
import React from 'react';
import { SPECIALTIES, specialtyLabel } from '../../config/specialties';
import { useT } from '../../i18n';
import './SpecialtyPicker.scss';

const SpecialtyPicker = ({ legend, value, onChange }) => {
  const t = useT();
  return (
  <fieldset className="skills">
    <legend>{legend}</legend>
    {SPECIALTIES.map((s) => {
      const on = value.includes(s);
      return <button key={s} type="button" aria-pressed={on} className={on ? 'is-on' : ''} onClick={() => onChange(on ? value.filter((x) => x !== s) : [...value, s])}>{t(specialtyLabel(s))}</button>;
    })}
  </fieldset>
  );
};

export default SpecialtyPicker;
