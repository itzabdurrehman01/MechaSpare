// src/pages/admin/AdminPricesPage.js — what each job costs in each area, and what the prices were learned from.
import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import api from '../../services/apiService';
import { bookingService } from '../../services/bookingService';
import { useToast } from '../../contexts/ToastContext';
import { Failed, Skeleton, day, pkr } from '../../components/Admin/AdminBits';
import './AdminPricesPage.scss';

const failText = (e) => e.response?.data?.message || e.message;
const num = (n) => Number(n).toLocaleString('en-US');
const count = (n, one, many) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** A city from the list, or any place found by its name. */
const PlacePicker = ({ cities, value, onChange, id }) => {
  const { showToast } = useToast();
  const [text, setText] = useState('');
  const [found, setFound] = useState([]);
  const [busy, setBusy] = useState(false);
  const search = async () => {
    if (text.trim().length < 3) return;
    setBusy(true);
    try {
      const list = await bookingService.searchPlaces(text.trim());
      setFound(list);
      if (!list.length) showToast('No place found. Try the area and the city, such as "Gulberg Lahore".', 'info');
    } catch (e) { showToast(e.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <div className="prices-place">
      <label className="adm-field"><span>City</span>
        <select value={cities.some((c) => c.name === value.name) ? value.name : ''} onChange={(e) => onChange(cities.find((c) => c.name === e.target.value))}>
          {!cities.some((c) => c.name === value.name) && <option value="">{value.name}</option>}
          {cities.map((c) => <option key={c.name}>{c.name}</option>)}
        </select>
      </label>
      <div className="adm-field"><label htmlFor={id}>Or search for an area</label>
        <div className="prices-search">
          <input id={id} type="search" value={text} placeholder="Gulberg Lahore" onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } }} />
          <button type="button" className="adm-btn" disabled={busy} onClick={search}>{busy ? 'Searching…' : 'Search'}</button>
        </div>
      </div>
      {found.length > 0 && (
        <ul className="prices-found">{found.slice(0, 5).map((r) => (
          <li key={r.id}><button type="button" onClick={() => { onChange({ name: r.address || r.name, coordinates: r.coordinates }); setFound([]); setText(''); }}><strong>{r.name}</strong><span>{r.address}</span></button></li>
        ))}</ul>
      )}
    </div>
  );
};

const AreaTable = ({ cities, version }) => {
  const [place, setPlace] = useState(cities.find((c) => c.name === 'Islamabad') || cities[0]);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    let live = true;
    setError('');
    api.get('/area-prices/table', { params: { lat: place.coordinates[0], lng: place.coordinates[1] } })
      .then((r) => live && setRows(r.data.rows)).catch((e) => live && setError(failText(e)));
    return () => { live = false; };
  }, [place]);
  useEffect(() => load(), [load, version]);
  return (
    <section className="admin-tool">
      <h2>Prices in {place.name}</h2>
      <p className="adm-note">In PKR, for the work only. Parts are extra.</p>
      <PlacePicker id="table-place" cities={cities} value={place} onChange={setPlace} />
      {error ? <Failed message={error} onRetry={load} /> : !rows ? <Skeleton /> : (
        <div className="prices-scroll">
          <table className="prices-table">
            <thead><tr><th scope="col">Job</th><th scope="col">Lowest</th><th scope="col">Fair</th><th scope="col">Highest</th><th scope="col">Real prices</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}><th scope="row">{r.label}{r.id === 'tow' && ', 10 km'}</th><td>{num(r.min)}</td><td><strong>{num(r.fair)}</strong></td><td>{num(r.max)}</td><td>{r.seen}</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  );
};

const AdminPricesPage = () => {
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [version, setVersion] = useState(0);
  const [form, setForm] = useState({ job: 'battery', price: '', km: '10', place: null });

  const load = useCallback(() => {
    setError('');
    api.get('/area-prices').then((r) => setData(r.data)).catch((e) => setError(failText(e)));
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (name, request, message) => {
    setBusy(name);
    try {
      const { data: next } = await request();
      if (next.jobs) { setData(next); setVersion((v) => v + 1); }
      showToast(message, 'success');
      return true;
    } catch (e) { showToast(failText(e), 'error'); return false; } finally { setBusy(''); }
  };
  if (error) return <Failed message={error} onRetry={load} />;
  if (!data) return <Skeleton />;

  const place = form.place || data.cities.find((c) => c.name === 'Islamabad') || data.cities[0];
  const { jobs, offers, known, online } = data.learnedFrom;
  const add = async (e) => {
    e.preventDefault();
    const ok = await run('add', () => api.post('/area-prices/known', {
      job: form.job, price: Number(form.price), km: form.job === 'tow' ? Number(form.km) : undefined, coordinates: place.coordinates, place: place.name.slice(0, 200),
    }), 'Added. Prices are updated.');
    if (ok) setForm((f) => ({ ...f, price: '' }));
  };
  const toggle = () => run('limit', async () => {
    const r = await api.put('/admin/settings', { limitPrices: !data.limitPrices });
    setData((d) => ({ ...d, limitPrices: r.data.settings.limitPrices }));
    return { data: {} };
  }, data.limitPrices ? 'Any price is allowed now' : 'Offers must stay in the range now');

  return (
    <div className="prices">
      <section className="admin-tool">
        <h2>How it learns</h2>
        <p>Prices come from {count(jobs, 'finished job', 'finished jobs')}, {count(offers, 'other offer', 'other offers')}, {count(known, 'price you added', 'prices you added')} and {count(online, 'price from websites', 'prices from websites')}. Finished jobs and your prices count most. It learns again by itself every few hours.</p>
        {data.accuracy && jobs + known >= 20 && <p>On real prices it hadn’t seen, it was off by about {data.accuracy.learned}% on average. The starting prices alone were off by {data.accuracy.starting}%.</p>}
        <div className="prices-switch">
          <span id="limit-label"><strong>Refuse offers outside the range</strong><small>Customers and mechanics can only offer between the lowest and highest price. When off, the range is only advice.</small></span>
          <button type="button" role="switch" aria-checked={data.limitPrices} aria-labelledby="limit-label" className="adm-switch" disabled={busy === 'limit'} onClick={toggle}><i /></button>
        </div>
        <div className="adm-actions prices-learn">
          <button type="button" className="adm-btn" disabled={!!busy} onClick={() => run('train', () => api.post('/area-prices/train'), 'Prices are up to date')}><RefreshCw size={16} /> {busy === 'train' ? 'Learning…' : 'Learn again now'}</button>
          {data.trainedAt && <span className="adm-note">Last learned on {day(data.trainedAt)}, {new Date(data.trainedAt).toLocaleTimeString('en-PK', { hour: 'numeric', minute: '2-digit' })}</span>}
        </div>
      </section>

      <AreaTable cities={data.cities} version={version} />

      <section className="admin-tool">
        <h2>Add a local price</h2>
        <p>Ask a mechanic what they charge for the work, without parts, and add it here.</p>
        <form className="prices-form" onSubmit={add}>
          <PlacePicker id="known-place" cities={data.cities} value={place} onChange={(p) => setForm({ ...form, place: p })} />
          <label className="adm-field"><span>Job</span><select value={form.job} onChange={(e) => setForm({ ...form, job: e.target.value })}>{data.jobs.map((j) => <option key={j.id} value={j.id}>{j.label}</option>)}</select></label>
          {form.job === 'tow' && <label className="adm-field"><span>Kilometres</span><input type="number" min={1} max={2000} required value={form.km} onChange={(e) => setForm({ ...form, km: e.target.value })} /></label>}
          <label className="adm-field"><span>Price in PKR</span><input type="number" min={100} max={500000} step={1} required value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
          <button type="submit" className="adm-btn adm-btn--main" disabled={!!busy}>{busy === 'add' ? 'Adding…' : 'Add price'}</button>
        </form>
        {data.known.length > 0 && (
          <ul className="prices-known">{data.known.map((k) => (
            <li key={k._id}><span><strong>{k.label}, {pkr(k.price)}</strong><small>{k.place}{k.km ? `, ${k.km} km` : ''}, added {day(k.createdAt)}</small></span>
              <button type="button" className="adm-btn" disabled={!!busy} aria-label={`Remove ${k.label}, ${pkr(k.price)}`} onClick={() => run('remove', () => api.delete(`/area-prices/known/${k._id}`), 'Removed. Prices are updated.')}><Trash2 size={16} /></button></li>
          ))}</ul>
        )}
      </section>

      <section className="admin-tool">
        <h2>Websites used</h2>
        <p>Collected on {day(data.sources.collected)}. These are advertised prices or estimates, so they count much less than real jobs.</p>
        <ul className="prices-sources">{data.sources.list.map((s) => <li key={s.url}><a href={s.url} target="_blank" rel="noreferrer">{s.name}</a></li>)}</ul>
      </section>
    </div>
  );
};

export default AdminPricesPage;
