// src/components/Booking/FittingForm.js
// For fitting booked with a parts order: which car, and where the mechanic should come.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, LocateFixed, MapPin } from 'lucide-react';
import LiveMap from '../Map/LiveMap';
import { bookingService } from '../../services/bookingService';
import useAuth from '../../hooks/useAuth';
import { useT } from '../../i18n';
import './FittingForm.scss';

const MAKES = ['Suzuki', 'Toyota', 'Honda', 'Kia', 'Hyundai', 'Daihatsu', 'Changan', 'MG', 'Nissan', 'Other'];
const ISLAMABAD = [33.6844, 73.0479];
const lastCar = () => { try { return JSON.parse(localStorage.getItem('mechaspare-last-vehicle')) || {}; } catch { return {}; } };

export const emptyFitting = () => {
  const car = lastCar();
  return { vehicle: { make: car.make || 'Suzuki', model: car.model || '', year: car.year || '' }, location: null };
};

/** What's still missing, or ''. */
export const fittingProblem = ({ vehicle, location }) => {
  const year = Number(vehicle.year);
  if (!vehicle.model.trim()) return 'Add your car’s model for the fitting';
  if (!year || year < 1970 || year > new Date().getFullYear() + 1) return 'Add the year your car was made, e.g. 2016';
  if (!location) return 'Show on the map where the mechanic should come';
  return '';
};

const FittingForm = ({ value, onChange }) => {
  const t = useT();
  const { user } = useAuth();
  const saved = user?.location?.coordinates;
  const [fly, setFly] = useState({ to: value.location?.coordinates || (saved?.length === 2 ? saved.map(Number) : ISLAMABAD), key: 0 });
  const [locating, setLocating] = useState(false);
  const [picking, setPicking] = useState(false);
  const chosen = useRef(!!value.location); // false until the customer moves the map or shares their location
  const latest = useRef(value);
  latest.current = value;
  const lookup = useRef(null);

  const setPlace = useCallback((coordinates) => {
    onChange({ ...latest.current, location: { coordinates } });
    clearTimeout(lookup.current);
    lookup.current = setTimeout(() => {
      bookingService.reverse(...coordinates)
        .then((p) => onChange({ ...latest.current, location: { coordinates, address: (p.address || '').slice(0, 200) || undefined, city: (p.city || '').slice(0, 60) || undefined } }))
        .catch(() => {});
    }, 450);
  }, [onChange]);
  useEffect(() => () => clearTimeout(lookup.current), []);

  const locate = () => {
    if (!('geolocation' in navigator)) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { chosen.current = true; const c = [pos.coords.latitude, pos.coords.longitude]; setFly({ to: c, key: Date.now() }); setPlace(c); setLocating(false); },
      () => setLocating(false),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  const setCar = (field) => (e) => onChange({ ...value, vehicle: { ...value.vehicle, [field]: field === 'year' ? e.target.value.replace(/\D/g, '') : e.target.value } });

  return (
    <div className="fitform">
      <div className="fitform__car">
        <select aria-label={t('Make')} value={value.vehicle.make} onChange={setCar('make')}>{MAKES.map((m) => <option key={m} value={m}>{t(m)}</option>)}</select>
        <input aria-label={t('Model')} placeholder={t('Model, e.g. Mehran')} maxLength={40} value={value.vehicle.model} onChange={setCar('model')} />
        <input aria-label={t('Year')} placeholder={t('Year')} inputMode="numeric" maxLength={4} value={value.vehicle.year} onChange={setCar('year')} />
      </div>
      <p className="fitform__place">
        <MapPin size={17} />
        <span>{value.location ? (value.location.address || t('Pinned location')) : t('Move the map to where the car will be')}</span>
        <button type="button" onClick={locate} disabled={locating}>{locating ? <Loader2 className="spin" size={16} /> : <LocateFixed size={16} />} {t('Use my location')}</button>
      </p>
      <div className="fitform__map">
        <LiveMap
          center={fly.to}
          centerKey={fly.key}
          zoom={14}
          pickMode
          picking={picking}
          onDragStart={() => { chosen.current = true; setPicking(true); }}
          onCenterChange={(c) => { setPicking(false); if (chosen.current) setPlace(c); }}
        />
      </div>
    </div>
  );
};

export default FittingForm;
