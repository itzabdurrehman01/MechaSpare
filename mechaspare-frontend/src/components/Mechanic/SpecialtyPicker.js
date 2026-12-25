// src/components/Mechanic/SpecialtyPicker.js
import React from 'react';
import { SPECIALTIES, specialtyLabel } from '../../config/specialties';
import './SpecialtyPicker.scss';

const SpecialtyPicker = ({ legend, value, onChange }) => (
  <fieldset className="skills">
    <legend>{legend}</legend>
    {SPECIALTIES.map((s) => {
      const on = value.includes(s);
      return <button key={s} type="button" aria-pressed={on} className={on ? 'is-on' : ''} onClick={() => onChange(on ? value.filter((x) => x !== s) : [...value, s])}>{specialtyLabel(s)}</button>;
    })}
  </fieldset>
);

export default SpecialtyPicker;
