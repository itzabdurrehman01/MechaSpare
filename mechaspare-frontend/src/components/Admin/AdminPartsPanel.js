// src/components/Admin/AdminPartsPanel.js — manage part photos and see stock at a glance.

import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ImagePlus, Trash2, Loader2, Package } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { normalizePart } from '../../services/sparePartsService';
import { useToast } from '../../contexts/ToastContext';
import './AdminPanels.scss';

const AdminPartsPanel = () => {
  const { showToast } = useToast();
  const [parts, setParts] = useState(null);
  const [busy, setBusy] = useState(null);
  const inputs = useRef({});

  useEffect(() => {
    adminService.getParts().then((d) => setParts(d.spareParts || [])).catch((e) => { setParts([]); showToast(e.message, 'error'); });
  }, [showToast]);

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

  return (
    <div className="admin-dashboard__section admin-dashboard__section--full">
      <div className="section-header">
        <h2><Package size={20} /> Parts and photos</h2>
        <span className="admin-panel__hint">JPG, PNG or WebP up to 3 MB. The newest photo becomes the main image.</span>
      </div>
      {parts === null ? <p className="no-data">Loading parts…</p> : parts.length === 0 ? <p className="no-data">No parts yet.</p> : (
        <ul className="admin-parts">
          {parts.map((raw) => {
            const part = normalizePart(raw);
            return (
              <li key={raw._id} className="admin-part">
                <Link to={`/spare-parts/${raw._id}`} className="admin-part__main"><img src={part.image} alt="" /></Link>
                <div className="admin-part__info">
                  <Link to={`/spare-parts/${raw._id}`}><strong>{raw.name}</strong></Link>
                  <span>{raw.partNumber}, PKR {Number(raw.price).toLocaleString()}</span>
                  <span className={`status-badge ${raw.stock === 0 ? 'status-cancelled' : raw.stock <= (raw.minStock || 5) ? 'status-pending' : 'status-completed'}`}>
                    {raw.stock === 0 ? 'Out of stock' : `${raw.stock} in stock`}
                  </span>
                </div>
                <div className="admin-part__thumbs">
                  {(raw.images || []).map((img) => (
                    <div key={img._id} className={`admin-part__thumb ${img.isPrimary ? 'is-main' : ''}`}>
                      <img src={normalizePart({ ...raw, images: [img] }).image} alt="" />
                      <button type="button" onClick={() => remove(raw, img)} aria-label="Remove photo" disabled={busy === raw._id}><Trash2 size={14} /></button>
                    </div>
                  ))}
                  <label className="admin-part__add">
                    {busy === raw._id ? <Loader2 size={18} className="spin" /> : <ImagePlus size={18} />}
                    <span>Add photo</span>
                    <input
                      ref={(el) => { inputs.current[raw._id] = el; }}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => upload(raw, e.target.files[0])}
                      disabled={busy === raw._id}
                    />
                  </label>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default AdminPartsPanel;
