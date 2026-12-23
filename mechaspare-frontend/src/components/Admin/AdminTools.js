// src/components/Admin/AdminTools.js
// Analytics, disputes, promo codes and platform settings for the admin page.
import React, { useEffect, useState } from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar } from 'recharts';
import { BarChart3, Scale, TicketPercent, SlidersHorizontal } from 'lucide-react';
import api from '../../services/apiService';
import { useToast } from '../../contexts/ToastContext';
import './AdminTools.scss';

const pkr = (n) => `PKR ${Math.round(Number(n) || 0).toLocaleString('en-US')}`;
const css = (name, fallback) => (typeof window === 'undefined' ? fallback : getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback);
const errMsg = (e, f) => e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || f;

// ---------- Analytics ----------
export const AnalyticsPanel = () => {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  useEffect(() => { setData(null); api.get('/admin/analytics/overview', { params: { days } }).then((r) => setData(r.data)).catch(() => setData(false)); }, [days]);
  const ink = css('--text-tertiary', '#646c75');
  const grid = css('--border-light', '#dedad2');
  return (
    <section className="admin-tool">
      <header className="admin-tool__head">
        <h2><BarChart3 size={20} /> Analytics</h2>
        <select value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">
          {[7, 30, 90].map((d) => <option key={d} value={d}>Last {d} days</option>)}
        </select>
      </header>
      {data === null ? <p className="admin-tool__muted">Loading…</p> : data === false ? <p className="admin-tool__muted">Couldn’t load analytics.</p> : (
        <>
          <div className="admin-kpis">
            <div><span>Revenue</span><strong>{pkr(data.totals.revenue)}</strong></div>
            <div><span>Requests</span><strong>{data.totals.requests}</strong></div>
            <div><span>Completed</span><strong>{data.completionRate}%</strong></div>
            <div><span>First offer in</span><strong>{data.avgMinutesToFirstOffer == null ? '–' : `${data.avgMinutesToFirstOffer} min`}</strong></div>
            <div><span>Parts orders</span><strong>{data.totals.orders}</strong></div>
          </div>
          <div className="admin-charts">
            <figure>
              <figcaption>Revenue per day (jobs + parts)</figcaption>
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={data.series.map((d) => ({ ...d, total: d.jobRevenue + d.orderRevenue }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={grid} vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} tick={{ fill: ink, fontSize: 11 }} minTickGap={24} />
                  <YAxis tick={{ fill: ink, fontSize: 11 }} width={56} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                  <Tooltip formatter={(v) => pkr(v)} labelFormatter={(l) => l} />
                  <Area type="monotone" dataKey="total" name="Revenue" stroke="#d49f00" fill="#f2b705" fillOpacity={0.25} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </figure>
            <figure>
              <figcaption>Requests by hour of day</figcaption>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.hours} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={grid} vertical={false} />
                  <XAxis dataKey="hour" tick={{ fill: ink, fontSize: 11 }} interval={2} />
                  <YAxis allowDecimals={false} tick={{ fill: ink, fontSize: 11 }} width={32} />
                  <Tooltip labelFormatter={(h) => `${h}:00–${h}:59`} />
                  <Bar dataKey="count" name="Requests" fill="#1f5eff" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </figure>
          </div>
          <div className="admin-lists">
            <div>
              <h3>Top mechanics</h3>
              {data.topMechanics.length === 0 ? <p className="admin-tool__muted">No finished jobs yet.</p> : (
                <ol>{data.topMechanics.map((m) => <li key={m.name}><strong>{m.name}</strong><span>{m.jobs} jobs · {pkr(m.revenue)}{m.rating ? ` · ${m.rating}★` : ''}</span></li>)}</ol>
              )}
            </div>
            <div>
              <h3>Requests by city</h3>
              <ol>{data.cities.map((c) => <li key={c.city}><strong>{c.city}</strong><span>{c.count}</span></li>)}</ol>
            </div>
          </div>
        </>
      )}
    </section>
  );
};

// ---------- Disputes ----------
const REASON = { not_fixed: 'Not fixed', overcharged: 'Overcharged', no_show: 'No-show', damage: 'Damage', behaviour: 'Behaviour', wrong_part: 'Wrong part', not_delivered: 'Not delivered', other: 'Other' };

const DisputeRow = ({ d, onDone }) => {
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [resolution, setResolution] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState(d.about?.paid === 'paid' && d.about?.method !== 'cash' && d.about?.method !== 'cod' ? 'original' : 'credit');
  const [busy, setBusy] = useState(false);
  const decide = async (status) => {
    setBusy(true);
    try {
      const { data } = await api.put(`/disputes/${d._id}/resolve`, { status, resolution, refundAmount: status === 'resolved' && amount ? Number(amount) : undefined, refundMethod: status === 'resolved' && amount ? method : 'none' });
      showToast(data.refundNote ? `Resolved. ${data.refundNote}` : 'Saved', 'success');
      onDone();
    } catch (e) {
      showToast(errMsg(e, 'Could not save'), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className={`dispute ${open ? 'is-open' : ''}`}>
      <button type="button" className="dispute__summary" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="dispute__reason">{REASON[d.reason]}</span>
        <strong>{d.about?.title || (d.kind === 'service' ? 'Job' : 'Order')}</strong>
        <span>{d.customer?.name}{d.about?.mechanic ? ` vs ${d.about.mechanic}` : ''} · {d.about?.amount ? pkr(d.about.amount) : ''} · {new Date(d.createdAt).toLocaleDateString('en-PK')}</span>
      </button>
      {open && (
        <div className="dispute__body">
          <p className="dispute__details">“{d.details}”</p>
          <p className="admin-tool__muted">{d.customer?.email} · {d.customer?.phone} · Payment: {d.about?.paid || 'unknown'}{d.about?.method ? ` (${d.about.method})` : ''}</p>
          <textarea rows={2} placeholder="What you decided (the customer sees this)" value={resolution} onChange={(e) => setResolution(e.target.value)} maxLength={1000} />
          <div className="dispute__refund">
            <label>Refund PKR <input type="number" min={1} max={d.about?.amount || undefined} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></label>
            <select value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Refund to">
              <option value="original">to the original payment</option>
              <option value="credit">as MechaSpare credit</option>
            </select>
          </div>
          <div className="dispute__actions">
            <button type="button" disabled={busy || resolution.trim().length < 5} onClick={() => decide('resolved')}>Resolve{amount ? ` and refund ${pkr(amount)}` : ''}</button>
            <button type="button" className="is-ghost" disabled={busy || resolution.trim().length < 5} onClick={() => decide('rejected')}>Reject</button>
          </div>
        </div>
      )}
    </li>
  );
};

export const DisputesPanel = () => {
  const [status, setStatus] = useState('open');
  const [list, setList] = useState(null);
  const load = () => api.get('/disputes', { params: { status } }).then((r) => setList(r.data.disputes)).catch(() => setList([]));
  useEffect(() => { setList(null); load(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="admin-tool">
      <header className="admin-tool__head">
        <h2><Scale size={20} /> Problems reported</h2>
        <div className="admin-tool__tabs">{['open', 'resolved', 'rejected'].map((s) => <button key={s} type="button" className={status === s ? 'is-on' : ''} onClick={() => setStatus(s)}>{s}</button>)}</div>
      </header>
      {list === null ? <p className="admin-tool__muted">Loading…</p> : list.length === 0 ? <p className="admin-tool__muted">Nothing here.</p> : (
        <ul className="disputes">{list.map((d) => (status === 'open'
          ? <DisputeRow key={d._id} d={d} onDone={load} />
          : <li key={d._id} className="dispute"><div className="dispute__summary"><span className="dispute__reason">{REASON[d.reason]}</span><strong>{d.about?.title}</strong><span>{d.resolution}{d.refund?.amount ? ` · refunded ${pkr(d.refund.amount)} (${d.refund.method})` : ''}</span></div></li>))}
        </ul>
      )}
    </section>
  );
};

// ---------- Promo codes ----------
export const PromosPanel = () => {
  const { showToast } = useToast();
  const [promos, setPromos] = useState(null);
  const [form, setForm] = useState({ code: '', type: 'percent', value: 10, maxDiscount: '', minOrder: '', usageLimit: '', perUserLimit: 1, expiresAt: '', description: '' });
  const load = () => api.get('/promos').then((r) => setPromos(r.data.promos)).catch(() => setPromos([]));
  useEffect(() => { load(); }, []);
  const create = async (e) => {
    e.preventDefault();
    try {
      await api.post('/promos', form);
      showToast(`Code ${form.code.toUpperCase()} created`, 'success');
      setForm({ ...form, code: '', description: '' });
      load();
    } catch (err) { showToast(errMsg(err, 'Could not create the code'), 'error'); }
  };
  const toggle = async (p) => { await api.put(`/promos/${p._id}`, { active: !p.active }).catch(() => {}); load(); };
  const f = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) });
  return (
    <section className="admin-tool">
      <header className="admin-tool__head"><h2><TicketPercent size={20} /> Promo codes</h2></header>
      <form className="promo-form" onSubmit={create}>
        <input placeholder="CODE" {...f('code')} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} required maxLength={20} aria-label="Code" />
        <select {...f('type')} aria-label="Type"><option value="percent">% off</option><option value="fixed">PKR off</option></select>
        <input type="number" min={1} {...f('value')} aria-label="Value" required />
        <input type="number" min={0} placeholder="Max PKR" {...f('maxDiscount')} aria-label="Maximum discount" />
        <input type="number" min={0} placeholder="Min order" {...f('minOrder')} aria-label="Minimum order" />
        <input type="number" min={1} placeholder="Total uses" {...f('usageLimit')} aria-label="Total uses" />
        <input type="date" {...f('expiresAt')} aria-label="Expires" />
        <input placeholder="Note (optional)" {...f('description')} maxLength={120} aria-label="Description" />
        <button type="submit">Create code</button>
      </form>
      {promos && promos.length > 0 && (
        <table className="promo-table">
          <thead><tr><th>Code</th><th>Discount</th><th>Used</th><th>Expires</th><th /></tr></thead>
          <tbody>{promos.map((p) => (
            <tr key={p._id} className={p.active ? '' : 'is-off'}>
              <td><strong>{p.code}</strong>{p.description ? <div className="admin-tool__muted">{p.description}</div> : null}</td>
              <td>{p.type === 'percent' ? `${p.value}%${p.maxDiscount ? ` (max ${pkr(p.maxDiscount)})` : ''}` : pkr(p.value)}{p.minOrder ? `, min ${pkr(p.minOrder)}` : ''}</td>
              <td>{p.usedCount}{p.usageLimit ? ` / ${p.usageLimit}` : ''}</td>
              <td>{p.expiresAt ? new Date(p.expiresAt).toLocaleDateString('en-PK') : '—'}</td>
              <td><button type="button" className="link-btn" onClick={() => toggle(p)}>{p.active ? 'Turn off' : 'Turn on'}</button></td>
            </tr>
          ))}</tbody>
        </table>
      )}
    </section>
  );
};

// ---------- Settings ----------
const FIELDS = [
  ['commissionPercent', 'MechaSpare fee on jobs (%)', 'Shown on mechanics’ statements.'],
  ['shippingFee', 'Parts delivery fee (PKR)', ''],
  ['freeShippingOver', 'Free delivery over (PKR)', '0 = never free.'],
  ['referralReward', 'Invite reward, each side (PKR)', 'Credit when an invited customer finishes their first booking.'],
  ['minCustomerOffer', 'Lowest customer offer (PKR)', ''],
];
export const SettingsPanel = () => {
  const { showToast } = useToast();
  const [values, setValues] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api.get('/admin/settings').then((r) => setValues(r.data.settings)).catch(() => setValues(false)); }, []);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload = Object.fromEntries(FIELDS.map(([k]) => [k, Number(values[k])]));
      const { data } = await api.put('/admin/settings', payload);
      setValues(data.settings);
      showToast('Settings saved', 'success');
    } catch (err) { showToast(errMsg(err, 'Could not save settings'), 'error'); } finally { setBusy(false); }
  };
  if (!values) return null;
  return (
    <section className="admin-tool">
      <header className="admin-tool__head"><h2><SlidersHorizontal size={20} /> Platform settings</h2></header>
      <form className="settings-form" onSubmit={save}>
        {FIELDS.map(([k, label, hint]) => (
          <label key={k}><span>{label}</span><input type="number" min={0} value={values[k] ?? ''} onChange={(e) => setValues({ ...values, [k]: e.target.value })} />{hint && <small>{hint}</small>}</label>
        ))}
        <button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button>
      </form>
    </section>
  );
};
