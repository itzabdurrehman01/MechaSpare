// src/components/Booking/PhotoPicker.js
// Up to 4 photos: of the problem when booking, or of the car before and after the work.
import React, { useRef, useState } from 'react';
import { Camera, X, Loader2 } from 'lucide-react';
import { customerService } from '../../services/customerService';
import { resolveAssetUrl } from '../../services/sparePartsService';
import { useToast } from '../../contexts/ToastContext';
import './Booking.scss';
import { useT } from '../../i18n';

const MOST = 4;

// Phone photos are big; shrink to ~1600px JPEG before uploading.
export const shrink = (file) => new Promise((resolve) => {
  if (!/^image\//.test(file.type) || file.size < 900_000) { resolve(file); return; }
  const img = new Image();
  img.onload = () => {
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => resolve(blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file), 'image/jpeg', 0.82);
    URL.revokeObjectURL(img.src);
  };
  img.onerror = () => resolve(file);
  img.src = URL.createObjectURL(file);
});

const PhotoPicker = ({ value = [], onChange, kind = 'request-photo', alt = 'Problem', addLabel = 'Add photos', canRemove = true, max: MAX = MOST }) => {
  const t = useT();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const { showToast } = useToast();

  const add = async (files) => {
    const room = MAX - value.length;
    const picked = [...files].slice(0, room);
    if (!picked.length) return;
    setBusy(true);
    const urls = [];
    for (const f of picked) {
      try {
        const { url } = await customerService.upload(kind, await shrink(f));
        urls.push(url);
      } catch (e) {
        showToast(e.message, 'error');
      }
    }
    setBusy(false);
    if (urls.length) onChange([...value, ...urls]);
  };

  return (
    <div className="photos">
      {value.map((url) => (
        <div className="photos__item" key={url}>
          <img src={resolveAssetUrl(url)} alt={t(alt)} />
          {canRemove && <button type="button" onClick={() => onChange(value.filter((u) => u !== url))} aria-label={t('Remove photo')}><X size={14} /></button>}
        </div>
      ))}
      {value.length < MAX && (
        <button type="button" className="photos__add" onClick={() => input.current?.click()} disabled={busy}>
          {busy ? <Loader2 className="spin" size={18} /> : <Camera size={18} />}
          <span>{value.length ? t('Add') : t(addLabel)}</span>
        </button>
      )}
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" multiple={MAX > 1} hidden onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
    </div>
  );
};

export default PhotoPicker;
