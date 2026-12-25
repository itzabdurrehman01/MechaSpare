// src/components/Booking/WhenPicker.js
// "Now" or a time later (30 minutes to 14 days ahead).
import React from 'react';
import { Zap, CalendarClock } from 'lucide-react';
import './Booking.scss';
import { useT } from '../../i18n';

const pad = (n) => String(n).padStart(2, '0');
// Value for <input type="datetime-local"> in local time.
const toLocalInput = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const roundUp = (d, mins = 15) => new Date(Math.ceil(d.getTime() / (mins * 60_000)) * mins * 60_000);

const WhenPicker = ({ value, onChange }) => {
  const t = useT();
  const min = roundUp(new Date(Date.now() + 30 * 60_000));
  const max = new Date(Date.now() + 14 * 24 * 3600_000);
  const later = !!value;
  return (
    <div className="when">
      <div className="when__toggle" role="radiogroup" aria-label={t('When do you need help?')}>
        <button type="button" role="radio" aria-checked={!later} className={!later ? 'is-on' : ''} onClick={() => onChange(null)}>
          <Zap size={16} /> {t('Now')}
        </button>
        <button type="button" role="radio" aria-checked={later} className={later ? 'is-on' : ''} onClick={() => onChange(roundUp(new Date(Date.now() + 2 * 3600_000), 30).toISOString())}>
          <CalendarClock size={16} /> {t('Later')}
        </button>
      </div>
      {later && (
        <label className="when__time">
          <span>{t('Date and time')}</span>
          <input
            type="datetime-local"
            min={toLocalInput(min)}
            max={toLocalInput(max)}
            step={900}
            value={toLocalInput(new Date(value))}
            onChange={(e) => e.target.value && onChange(new Date(e.target.value).toISOString())}
          />
          <small>{t('Mechanics can make offers now; the one you pick comes at this time.')}</small>
        </label>
      )}
    </div>
  );
};

export default WhenPicker;
