// src/components/Mechanic/WorkDetails.js
// Which vehicles a mechanic works on, and where their workshop is.
import React, { useState } from 'react';
import { LocateFixed, Store } from 'lucide-react';
import PlaceSearch from '../Booking/PlaceSearch';
import Button from '../UI/Button';
import { VEHICLE_TYPES } from '../../config/requests';
import { bookingService } from '../../services/bookingService';
import { mechanicService } from '../../services/mechanicService';
import { useToast } from '../../contexts/ToastContext';
import { useT } from '../../i18n';
import './SpecialtyPicker.scss';
import './WorkDetails.scss';

const WorkDetails = ({ vehicleTypes, workshop }) => {
  const t = useT();
  const { showToast } = useToast();
  const all = VEHICLE_TYPES.map(([id]) => id);
  const [types, setTypes] = useState(vehicleTypes?.length ? vehicleTypes : all);
  const [shop, setShop] = useState(workshop?.coordinates?.length === 2 ? workshop : null);
  const [busy, setBusy] = useState(false);
  const here = () => navigator.geolocation?.getCurrentPosition(async (p) => {
    const coordinates = [p.coords.latitude, p.coords.longitude];
    const place = await bookingService.reverse(...coordinates).catch(() => ({}));
    setShop({ coordinates, address: (place.address || '').slice(0, 200) });
  }, () => showToast("Couldn't get your location. Allow location access, or move the map to where you are.", 'info'), { enableHighAccuracy: true, timeout: 10000 });
  const save = async () => {
    if (!types.length) { showToast('Choose at least one type of vehicle', 'error'); return; }
    setBusy(true);
    try {
      await mechanicService.updateProfile({ vehicleTypes: types.length === all.length ? [] : types, workshop: shop ? { address: shop.address, coordinates: shop.coordinates } : { address: '', coordinates: null } });
      showToast('Saved', 'success');
    } catch (e) { showToast(e.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="work-details">
      <fieldset className="skills">
        <legend>{t('Which vehicles do you work on?')}</legend>
        {VEHICLE_TYPES.map(([id, label]) => {
          const on = types.includes(id);
          return <button key={id} type="button" aria-pressed={on} className={on ? 'is-on' : ''} onClick={() => setTypes(on ? types.filter((x) => x !== id) : [...types, id])}>{t(label)}</button>;
        })}
      </fieldset>
      <div className="work-details__shop">
        <strong>{t('Your workshop (optional)')}</strong>
        <p>{t('With an address, you also get jobs from customers who want to bring their vehicle to you.')}</p>
        {shop ? (
          <p className="work-details__at"><Store size={18} aria-hidden="true" /> <span>{shop.address || t('Pinned location')}</span> <button type="button" onClick={() => setShop(null)}>{t('Remove')}</button></p>
        ) : (
          <>
            <PlaceSearch label={t('Search your workshop’s address')} onPick={(r) => setShop({ coordinates: r.coordinates, address: r.address })} />
            <button type="button" className="work-details__here" onClick={here}><LocateFixed size={17} aria-hidden="true" /> {t('I’m at my workshop now')}</button>
          </>
        )}
      </div>
      <Button onClick={save} loading={busy}>{t('Save vehicles and workshop')}</Button>
    </div>
  );
};

export default WorkDetails;
