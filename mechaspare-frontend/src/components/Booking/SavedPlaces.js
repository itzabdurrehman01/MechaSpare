// src/components/Booking/SavedPlaces.js
// One-tap places (Home, Work...) on the request screen, and saving the current pin.
import React, { useEffect, useState } from 'react';
import { Home, Briefcase, MapPin, Plus, X } from 'lucide-react';
import useAuth from '../../hooks/useAuth';
import { customerService } from '../../services/customerService';
import { useToast } from '../../contexts/ToastContext';
import './Booking.scss';
import { useT } from '../../i18n';

const iconFor = (label) => (/home|ghar/i.test(label) ? Home : /work|office|daftar/i.test(label) ? Briefcase : MapPin);

const SavedPlaces = ({ center, place, onPick }) => {
  const t = useT();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [places, setPlaces] = useState([]);
  const [naming, setNaming] = useState(false);
  const [label, setLabel] = useState('');

  useEffect(() => {
    if (user?.role === 'customer') customerService.places().then(setPlaces).catch(() => {});
  }, [user]);

  if (user?.role !== 'customer') return null;

  const save = async (e) => {
    e.preventDefault();
    const name = label.trim();
    if (!name) return;
    try {
      setPlaces(await customerService.savePlace({ label: name, address: place.address, city: place.city, province: place.province, coordinates: center }));
      showToast(t('Saved as {name}', { name }), 'success');
      setNaming(false);
      setLabel('');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div className="saved-places">
      {places.map((p) => {
        const Icon = iconFor(p.label);
        return (
          <button type="button" key={p._id} className="chip" onClick={() => onPick(p)} title={p.address}>
            <Icon size={14} /> {t(p.label)}
          </button>
        );
      })}
      {naming ? (
        <form className="saved-places__form" onSubmit={save}>
          <input autoFocus maxLength={30} placeholder={t('Name, e.g. Home')} value={label} onChange={(e) => setLabel(e.target.value)} aria-label={t('Name for this place')} />
          <button type="submit" className="chip is-on">{t('Save')}</button>
          <button type="button" className="saved-places__x" onClick={() => setNaming(false)} aria-label={t('Cancel')}><X size={14} /></button>
        </form>
      ) : (
        <button type="button" className="chip chip--ghost" onClick={() => setNaming(true)}>
          <Plus size={14} /> {t('Save this spot')}
        </button>
      )}
    </div>
  );
};

export default SavedPlaces;
