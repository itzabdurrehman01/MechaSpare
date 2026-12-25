// src/components/Settings/PlacesAndFavorites.js
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Trash2, Star, Heart } from 'lucide-react';
import { customerService } from '../../services/customerService';
import { useToast } from '../../contexts/ToastContext';
import { useT } from '../../i18n';

export const SavedPlacesSettings = () => {
  const t = useT();
  const { showToast } = useToast();
  const [places, setPlaces] = useState(null);
  useEffect(() => { customerService.places().then(setPlaces).catch(() => setPlaces([])); }, []);
  const remove = async (p) => {
    try { setPlaces(await customerService.removePlace(p._id)); showToast(t('{label} removed', { label: p.label }), 'success'); } catch (e) { showToast(e.message, 'error'); }
  };
  return (
    <div>
      <h2>{t('Saved places')}</h2>
      <p className="settings__lead">{t('Places you save show as one-tap buttons when you request a mechanic. Save one from the request screen with “Save this spot”.')}</p>
      {places === null ? <p className="settings__lead">{t('Loading…')}</p> : places.length === 0 ? (
        <p className="settings__lead">{t('No saved places yet.')}{' '}<Link to="/request-service">{t('Open the request screen')}</Link>{' '}{t('to save Home or Work.')}</p>
      ) : (
        <ul className="settings__list">
          {places.map((p) => (
            <li key={p._id}>
              <MapPin size={18} />
              <div><strong>{t(p.label)}</strong><span>{p.address || `${p.coordinates[0].toFixed(4)}, ${p.coordinates[1].toFixed(4)}`}</span></div>
              <button type="button" onClick={() => remove(p)} aria-label={t('Remove {label}', { label: p.label })}><Trash2 size={17} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const FavoriteMechanicsSettings = () => {
  const t = useT();
  const { showToast } = useToast();
  const [favs, setFavs] = useState(null);
  useEffect(() => { customerService.favorites().then(setFavs).catch(() => setFavs([])); }, []);
  const remove = async (m) => {
    try {
      await customerService.removeFavorite(m._id);
      setFavs((list) => list.filter((x) => x._id !== m._id));
      showToast(t('{name} removed from favourites', { name: m.name }), 'success');
    } catch (e) { showToast(e.message, 'error'); }
  };
  return (
    <div>
      <h2>{t('Favourite mechanics')}</h2>
      <p className="settings__lead">{t('When a favourite sends you an offer, it’s marked and shown first. Add mechanics from a finished job’s page.')}</p>
      {favs === null ? <p className="settings__lead">{t('Loading…')}</p> : favs.length === 0 ? (
        <p className="settings__lead">{t('No favourites yet.')}</p>
      ) : (
        <ul className="settings__list">
          {favs.map((m) => (
            <li key={m._id}>
              <Heart size={18} />
              <div>
                <strong>{m.name}</strong>
                <span><Star size={12} />{' '}{[m.rating || t('New'), t('{n} jobs', { n: m.completedJobs }), ...(m.specialties || []).slice(0, 2).map((s) => t(s))].join(', ')}</span>
              </div>
              <Link className="settings__again" to="/request-service" state={{ askFirst: { _id: m._id, name: m.name.split(' ')[0] } }}>{t('Book')}</Link>
              <button type="button" onClick={() => remove(m)} aria-label={t('Remove {name}', { name: m.name })}><Trash2 size={17} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
