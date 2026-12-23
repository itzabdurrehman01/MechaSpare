// src/components/Settings/PlacesAndFavorites.js
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Trash2, Star, Heart } from 'lucide-react';
import { customerService } from '../../services/customerService';
import { useToast } from '../../contexts/ToastContext';

export const SavedPlacesSettings = () => {
  const { showToast } = useToast();
  const [places, setPlaces] = useState(null);
  useEffect(() => { customerService.places().then(setPlaces).catch(() => setPlaces([])); }, []);
  const remove = async (p) => {
    try { setPlaces(await customerService.removePlace(p._id)); showToast(`${p.label} removed`, 'success'); } catch (e) { showToast(e.message, 'error'); }
  };
  return (
    <div>
      <h2>Saved places</h2>
      <p className="settings__lead">Places you save show as one-tap buttons when you request a mechanic. Save one from the request screen with “Save this spot”.</p>
      {places === null ? <p className="settings__lead">Loading…</p> : places.length === 0 ? (
        <p className="settings__lead">No saved places yet. <Link to="/request-service">Open the request screen</Link> to save Home or Work.</p>
      ) : (
        <ul className="settings__list">
          {places.map((p) => (
            <li key={p._id}>
              <MapPin size={18} />
              <div><strong>{p.label}</strong><span>{p.address || `${p.coordinates[0].toFixed(4)}, ${p.coordinates[1].toFixed(4)}`}</span></div>
              <button type="button" onClick={() => remove(p)} aria-label={`Remove ${p.label}`}><Trash2 size={17} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export const FavoriteMechanicsSettings = () => {
  const { showToast } = useToast();
  const [favs, setFavs] = useState(null);
  useEffect(() => { customerService.favorites().then(setFavs).catch(() => setFavs([])); }, []);
  const remove = async (m) => {
    try {
      await customerService.removeFavorite(m._id);
      setFavs((list) => list.filter((x) => x._id !== m._id));
      showToast(`${m.name} removed from favourites`, 'success');
    } catch (e) { showToast(e.message, 'error'); }
  };
  return (
    <div>
      <h2>Favourite mechanics</h2>
      <p className="settings__lead">When a favourite sends you an offer, it’s marked and shown first. Add mechanics from a finished job’s page.</p>
      {favs === null ? <p className="settings__lead">Loading…</p> : favs.length === 0 ? (
        <p className="settings__lead">No favourites yet.</p>
      ) : (
        <ul className="settings__list">
          {favs.map((m) => (
            <li key={m._id}>
              <Heart size={18} />
              <div>
                <strong>{m.name}</strong>
                <span><Star size={12} /> {m.rating || 'New'} · {m.completedJobs} jobs{m.specialties?.length ? ` · ${m.specialties.slice(0, 2).join(', ')}` : ''}</span>
              </div>
              <button type="button" onClick={() => remove(m)} aria-label={`Remove ${m.name}`}><Trash2 size={17} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
