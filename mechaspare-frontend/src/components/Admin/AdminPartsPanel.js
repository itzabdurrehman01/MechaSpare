// src/components/Admin/AdminPartsPanel.js — manage part photos and see stock at a glance.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ImagePlus, Trash2, Loader2, Boxes } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { normalizePart } from '../../services/sparePartsService';
import { useToast } from '../../contexts/ToastContext';
import PricePlate from '../Cards/PricePlate';
import { Empty, Failed, SearchBox, Skeleton, Tabs } from './AdminBits';

const AdminPartsPanel = () => {
  const { showToast } = useToast();
  const [parts, setParts] = useState(null);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [params, setParams] = useSearchParams();
  const show = params.get('show') === 'low' ? 'low' : 'all';
  const inputs = useRef({});

  const load = useCallback(() => {
    let live = true;
    setParts(null);
    setError('');
    adminService.getParts({ limit: 100, search, status: show === 'low' ? 'low-stock' : undefined })
      .then((d) => live && setParts(d.spareParts || []))
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [search, show]);
  useEffect(() => load(), [load]);

  const setImages = (id, images) => setParts((list) => list.map((p) => (p._id === id ? { ...p, images } : p)));

  const upload = async (part, file) => {
    if (!file) return;
    setBusy(part._id);
    try {
      setImages(part._id, await adminService.uploadPartImage(part._id, file));
      showToast(`Photo added to ${part.name}`, 'success');
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setBusy(null);
      if (inputs.current[part._id]) inputs.current[part._id].value = '';
    }
  };

  const remove = async (part, img) => {
    if (!window.confirm('Remove this photo?')) return;
    setBusy(part._id);
    try {
      setImages(part._id, await adminService.deletePartImage(part._id, img._id));
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const bar = (
    <div className="adm-bar">
      <SearchBox placeholder="Search by name, brand or part number" onSearch={setSearch} />
      <Tabs label="Stock" value={show} onChange={(v) => setParams(v === 'low' ? { show: 'low' } : {}, { replace: true })} options={[['all', 'All parts'], ['low', 'Running low']]} />
    </div>
  );

  return (
    <>
      {bar}
      {error ? <Failed message={error} onRetry={load} /> : parts === null ? <Skeleton /> : parts.length === 0 ? (
        <Empty icon={Boxes} title={show === 'low' && !search ? 'Stock looks fine' : 'No parts match'}>{show === 'low' && !search ? 'Parts show up here when they are nearly sold out.' : 'Try another name or part number.'}</Empty>
      ) : (
        <ul className="adm-grid adm-grid--parts">
          {parts.map((raw) => {
            const part = normalizePart(raw);
            const low = raw.minStock || 5;
            const level = raw.stock === 0 ? 'out' : raw.stock <= low ? 'low' : 'ok';
            const isBusy = busy === raw._id;
            return (
              <li key={raw._id} className="adm-card adm-part">
                <Link to={`/spare-parts/${raw._id}`} className="bay adm-part__bay" data-cat={raw.category} aria-label={`See ${raw.name} in the shop`}><img src={part.image} alt="" loading="lazy" /></Link>
                <div className="adm-part__info">
                  <h3>{raw.name}</h3>
                  <p>{raw.partNumber}</p>
                  <PricePlate value={raw.price} size="sm" />
                </div>
                <div className={`adm-stock is-${level}`}>
                  <span>{level === 'out' ? 'Sold out' : level === 'low' ? `Only ${raw.stock} left` : `${raw.stock} in stock`}</span>
                  <i style={{ '--fill': Math.min(1, raw.stock / (low * 4)) }} />
                </div>
                <div className="adm-thumbs">
                  {(raw.images || []).map((img) => (
                    <div key={img._id} className={`adm-thumb ${img.isPrimary ? 'is-main' : ''}`} title={img.isPrimary ? 'Main photo' : undefined}>
                      <img src={normalizePart({ ...raw, images: [img] }).image} alt="" />
                      <button type="button" onClick={() => remove(raw, img)} aria-label={`Remove photo of ${raw.name}`} disabled={isBusy}><Trash2 size={14} /></button>
                    </div>
                  ))}
                  <label className="adm-thumbs__add">
                    {isBusy ? <Loader2 size={18} className="adm-spin" /> : <ImagePlus size={18} />}
                    <span>Add photo</span>
                    <input
                      ref={(el) => { inputs.current[raw._id] = el; }}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      aria-label={`Add photo of ${raw.name}`}
                      onChange={(e) => upload(raw, e.target.files[0])}
                      disabled={isBusy}
                    />
                  </label>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <p className="adm-note">Photos can be JPG, PNG or WebP, up to 3 MB. The newest one becomes the main photo.</p>
    </>
  );
};

export default AdminPartsPanel;
