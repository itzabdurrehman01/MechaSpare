// src/components/Admin/AdminPartsPanel.js — add parts, change price and stock, manage photos.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ImagePlus, Trash2, Loader2, Boxes, Pencil, Plus, EyeOff } from 'lucide-react';
import { adminService } from '../../services/adminService';
import { normalizePart } from '../../services/sparePartsService';
import { useToast } from '../../contexts/ToastContext';
import PricePlate from '../Cards/PricePlate';
import { useAdminStore } from '../../stores/adminStore';
import { Empty, Failed, SearchBox, Skeleton, Tabs } from './AdminBits';

const CATEGORIES = ['Engine', 'Brakes', 'Electrical', 'Transmission', 'Suspension', 'Tyres', 'Body', 'Interior', 'Exterior'];
const NEW_PART = { name: '', partNumber: '', category: 'Engine', brand: '', company: '', description: '', price: '', stock: '' };

const AddPart = ({ onAdded, onClose }) => {
  const { showToast } = useToast();
  const [form, setForm] = useState(NEW_PART);
  const [busy, setBusy] = useState(false);
  const f = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }), required: true });
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const part = await adminService.createPart({ ...form, price: Number(form.price), stock: Number(form.stock) });
      showToast(`${part.name} is in the shop. Add a photo next.`, 'success');
      onAdded(part);
    } catch (err) {
      showToast(err.message, 'error');
      setBusy(false);
    }
  };
  return (
    <section className="admin-tool">
      <h2>Add a part</h2>
      <form className="adm-form" onSubmit={save}>
        <label className="adm-field"><span>Name</span><input {...f('name')} maxLength={100} autoFocus /></label>
        <label className="adm-field"><span>Part number</span><input {...f('partNumber')} maxLength={40} /></label>
        <label className="adm-field"><span>Category</span><select {...f('category')}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="adm-field"><span>Brand</span><input {...f('brand')} maxLength={60} /></label>
        <label className="adm-field"><span>For which car make?</span><input {...f('company')} maxLength={60} placeholder="Toyota" /></label>
        <label className="adm-field"><span>Price (PKR)</span><input type="number" min={1} {...f('price')} /></label>
        <label className="adm-field"><span>How many you have</span><input type="number" min={0} {...f('stock')} /></label>
        <label className="adm-field adm-field--wide"><span>Description</span><textarea rows={2} {...f('description')} maxLength={1000} /></label>
        <div className="adm-actions"><button type="submit" className="adm-btn adm-btn--main" disabled={busy}>Add part</button><button type="button" className="adm-btn" onClick={onClose}>Go back</button></div>
      </form>
    </section>
  );
};

const EditPart = ({ part, onSaved, onClose }) => {
  const { showToast } = useToast();
  const [price, setPrice] = useState(String(part.price));
  const [stock, setStock] = useState(String(part.stock));
  const [busy, setBusy] = useState(false);
  const save = async (changes, message) => {
    setBusy(true);
    try {
      onSaved(await adminService.updatePart(part._id, changes));
      showToast(message, 'success');
    } catch (err) {
      showToast(err.message, 'error');
      setBusy(false);
    }
  };
  const submit = (e) => {
    e.preventDefault();
    // Send only what changed: a customer may have bought one while this was open.
    const changes = {};
    if (Number(price) !== part.price) changes.price = Number(price);
    if (Number(stock) !== part.stock) changes.stock = Number(stock);
    if (Object.keys(changes).length) save(changes, `${part.name} saved`); else onClose();
  };
  return (
    <form className="adm-reason adm-part__edit" onSubmit={submit}>
      <label className="adm-field"><span>Price (PKR)</span><input type="number" min={1} required value={price} onChange={(e) => setPrice(e.target.value)} autoFocus /></label>
      <label className="adm-field"><span>In stock</span><input type="number" min={0} step={1} required value={stock} onChange={(e) => setStock(e.target.value)} /></label>
      <div className="adm-actions">
        <button type="submit" className="adm-btn adm-btn--main" disabled={busy}>Save</button>
        <button type="button" className="adm-btn" disabled={busy} onClick={() => save({ isActive: !part.isActive }, part.isActive ? 'Hidden from the shop' : 'Back in the shop')}>{part.isActive ? 'Hide from shop' : 'Show in shop'}</button>
        <button type="button" className="adm-btn" onClick={onClose}>Go back</button>
      </div>
    </form>
  );
};

const AdminPartsPanel = () => {
  const { showToast } = useToast();
  const [parts, setParts] = useState(null);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [params, setParams] = useSearchParams();
  const show = params.get('show') === 'low' ? 'low' : 'all';
  const inputs = useRef({});
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const refreshCounts = useAdminStore((s) => s.refresh);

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
      {!adding && <button type="button" className="adm-btn adm-btn--main" onClick={() => setAdding(true)}><Plus size={17} /> Add a part</button>}
    </div>
  );

  return (
    <>
      {bar}
      {adding && <AddPart onClose={() => setAdding(false)} onAdded={(p) => { setAdding(false); setParts((list) => [p, ...(list || [])]); refreshCounts(); }} />}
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
                  {!raw.isActive && <p className="adm-part__hidden"><EyeOff size={14} /> Hidden from the shop</p>}
                  <PricePlate value={raw.price} size="sm" />
                </div>
                <div className={`adm-stock is-${level}`}>
                  <span>{level === 'out' ? 'Sold out' : level === 'low' ? `Only ${raw.stock} left` : `${raw.stock} in stock`}</span>
                  <i style={{ '--fill': Math.min(1, raw.stock / (low * 4)) }} />
                </div>
                {editing === raw._id
                  ? <EditPart part={raw} onClose={() => setEditing(null)} onSaved={(p) => { setEditing(null); setParts((list) => list.map((x) => (x._id === p._id ? { ...x, price: p.price, stock: p.stock, isActive: p.isActive } : x))); refreshCounts(); }} />
                  : <button type="button" className="adm-btn adm-part__change" onClick={() => setEditing(raw._id)} aria-label={`Change price or stock of ${raw.name}`}><Pencil size={15} /> Change price or stock</button>}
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
