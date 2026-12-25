// src/components/Mechanic/PortfolioManager.js
// A mechanic's photos of past work, which customers see before choosing them.
import React, { useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import api from '../../services/apiService';
import { customerService } from '../../services/customerService';
import { resolveAssetUrl } from '../../services/sparePartsService';
import { useT } from '../../i18n';
import { useToast } from '../../contexts/ToastContext';
import { shrink } from '../Booking/PhotoPicker';
import Button from '../UI/Button';
import './PortfolioManager.scss';

const MAX = 8;

const PortfolioManager = ({ initial = [] }) => {
  const { showToast } = useToast();
  const t = useT();
  const input = useRef(null);
  const [photos, setPhotos] = useState(initial);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);

  const add = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      const { url } = await customerService.upload('work-photo', await shrink(file));
      const { data } = await api.post('/mechanics/portfolio', { url, caption: caption.trim() || undefined });
      setPhotos(data.portfolio);
      setCaption('');
      showToast('Photo added. Customers can see it now.', 'success');
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async (p) => {
    if (!window.confirm(t('Remove this photo? It can’t be brought back.'))) return;
    try {
      const { data } = await api.delete(`/mechanics/portfolio/${p._id}`);
      setPhotos(data.portfolio);
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  return (
    <div className="portfolio">
      <p>{t('Show customers what you’ve fixed. They see these photos next to your offer.')}</p>
      {photos.length > 0 && (
        <ul>
          {photos.map((p) => (
            <li key={p._id}>
              <img src={resolveAssetUrl(p.url)} alt={p.caption || t('Past work')} loading="lazy" />
              <span>{p.caption}</span>
              <button type="button" onClick={() => remove(p)} aria-label={t('Remove {photo}', { photo: p.caption || t('photo') })}><Trash2 size={16} /></button>
            </li>
          ))}
        </ul>
      )}
      {photos.length < MAX ? (
        <div className="portfolio__add">
          <input type="text" maxLength={80} aria-label={t('What the photo shows')} placeholder={t('What it shows, e.g. new clutch on a Corolla')} value={caption} onChange={(e) => setCaption(e.target.value)} />
          <Button variant="secondary" onClick={() => input.current?.click()} loading={busy} leftIcon={<ImagePlus size={18} />}>{t('Add photo')}</Button>
          <input ref={input} type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label={t('Photo of your work')} onChange={(e) => { add(e.target.files[0]); e.target.value = ''; }} />
        </div>
      ) : <p>{t('You’re showing the most photos possible ({n}).', { n: MAX })}</p>}
    </div>
  );
};

export default PortfolioManager;
