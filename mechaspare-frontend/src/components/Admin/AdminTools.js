// src/components/Admin/AdminTools.js
// Analytics, disputes, promo codes and platform settings for the admin page.
import React, { useEffect, useState } from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar } from 'recharts';
import { ChevronDown, Scale, SlidersHorizontal, TicketPercent, Siren } from 'lucide-react';
import api from '../../services/apiService';
import { useToast } from '../../contexts/ToastContext';
import PricePlate from '../Cards/PricePlate';
import { useAdminStore } from '../../stores/adminStore';
import { Empty, PhotoRow, Skeleton, Tabs, pkr } from './AdminBits';
import { PROBLEMS } from '../../config/requests';
import { BackupPanel, TwoStepPanel } from './AdminSafety';
import { ContactPanel, TransferAccountsPanel } from './AdminShopDetails';

const css = (name, fallback) => (typeof window === 'undefined' ? fallback : getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback);
const errMsg = (e, f) => e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || f;

// ---------- Analytics ----------
export const AnalyticsPanel = () => {
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  useEffect(() => { setData(null); api.get('/admin/analytics/overview', { params: { days } }).then((r) => setData(r.data)).catch(() => setData(false)); }, [days]);
  const ink = css('--text-tertiary', '#646c75');
  const grid = css('--border-light', '#dbe1e6');
  return (
    <section className="admin-tool">
      <header className="admin-tool__head">
        <h2>How it’s going</h2>
        <Tabs label="Period" value={days} onChange={setDays} options={[[7, '7 days'], [30, '30 days'], [90, '90 days']]} />
      </header>
      {data === null ? <Skeleton rows={2} /> : data === false ? <p className="admin-tool__muted">Couldn’t load analytics.</p> : (
        <>
          <div className="admin-kpis">
            <div className="is-money"><span>Money in</span><PricePlate value={data.totals.revenue} size="lg" /></div>
            <div><span>Jobs requested</span><strong>{data.totals.requests}</strong></div>
            <div><span>Jobs finished</span><strong>{data.completionRate}%</strong></div>
            <div><span>Wait for first offer</span><strong>{data.avgMinutesToFirstOffer == null ? 'No data' : `${data.avgMinutesToFirstOffer} min`}</strong></div>
            <div><span>Time to agree a mechanic</span><strong>{data.avgMinutesToMatch == null ? 'No data' : `${data.avgMinutesToMatch} min`}</strong></div>
            <div><span>Parts orders</span><strong>{data.totals.orders}</strong></div>
          </div>
          <div className="admin-charts">
            <figure>
              <figcaption>Money in each day, from jobs and parts</figcaption>
              {data.totals.revenue === 0 ? <p className="adm-nochart">No sales in this period yet.</p> : (
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={data.series.map((d) => ({ ...d, total: d.jobRevenue + d.orderRevenue }))} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={grid} vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} tick={{ fill: ink, fontSize: 11 }} minTickGap={24} />
                  <YAxis tick={{ fill: ink, fontSize: 11 }} width={56} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                  <Tooltip formatter={(v) => pkr(v)} labelFormatter={(l) => l} />
                  <Area type="monotone" dataKey="total" name="Revenue" stroke="#d49f00" fill="#f2b705" fillOpacity={0.25} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>)}
            </figure>
            <figure>
              <figcaption>When drivers ask for help, by hour</figcaption>
              {data.totals.requests === 0 ? <p className="adm-nochart">No requests in this period yet.</p> : (
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.hours} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke={grid} vertical={false} />
                  <XAxis dataKey="hour" tick={{ fill: ink, fontSize: 11 }} interval={2} />
                  <YAxis allowDecimals={false} tick={{ fill: ink, fontSize: 11 }} width={32} />
                  <Tooltip labelFormatter={(h) => `${h}:00–${h}:59`} />
                  <Bar dataKey="count" name="Requests" fill="#1f5eff" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>)}
            </figure>
          </div>
          <div className="admin-lists">
            <div>
              <h3>Top mechanics</h3>
              {data.topMechanics.length === 0 ? <p className="admin-tool__muted">No finished jobs yet.</p> : (
                <ol>{data.topMechanics.map((m) => <li key={m.name}><strong>{m.name}</strong><span>{m.jobs} {m.jobs === 1 ? 'job' : 'jobs'}, {pkr(m.revenue)}{m.rating ? `, rated ${m.rating}` : ''}</span></li>)}</ol>
              )}
            </div>
            <div>
              <h3>Busiest cities</h3>
              {data.cities.length === 0 ? <p className="admin-tool__muted">No requests yet.</p> : (
                <ol className="adm-bars">{data.cities.map((c) => <li key={c.city} style={{ '--w': c.count / Math.max(...data.cities.map((x) => x.count)) }}><strong>{c.city}</strong><span>{c.count}</span></li>)}</ol>
              )}
            </div>
            <div>
              <h3>Why jobs are cancelled</h3>
              {!data.cancelReasons?.length ? <p className="admin-tool__muted">No cancellations in this period.</p> : (
                <ol>{data.cancelReasons.map((r) => <li key={`${r.by}${r.reason}`}><strong>{r.reason}</strong><span>{r.count} by {r.by === 'mechanic' ? 'mechanics' : r.by === 'customer' ? 'drivers' : 'the system or an admin'}</span></li>)}</ol>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
};

// ---------- Disputes ----------
const REASON = { not_fixed: 'Not fixed', overcharged: 'Overcharged', no_show: 'No-show', damage: 'Damage', behaviour: 'Behaviour', safety: 'Felt unsafe', wrong_part: 'Wrong part', not_delivered: 'Not delivered', other: 'Other' };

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
        <span>{[`${d.customer?.name || 'Customer'}${d.about?.mechanic ? ` and ${d.about.mechanic}` : ''}`, d.about?.amount && pkr(d.about.amount), new Date(d.createdAt).toLocaleDateString('en-PK')].filter(Boolean).join(', ')}</span>
        <ChevronDown className="dispute__chev" size={20} aria-hidden="true" />
      </button>
      {open && (
        <div className="dispute__body">
          <p className="dispute__details">“{d.details}”</p>
          {d.reportedBy === 'mechanic' && <p className="admin-tool__muted">Reported by the mechanic about the customer.</p>}
          {d.froze && <p className="adm-warn">Both accounts are on hold until you decide this. Ban one from the Accounts page if you need to.</p>}
          <p className="admin-tool__muted">{[d.customer?.email, d.customer?.phone].filter(Boolean).join(', ')}. Payment: {d.about?.paid || 'unknown'}{d.about?.method ? ` (${d.about.method})` : ''}</p>
          {d.about?.extras?.length > 0 && <p className="admin-tool__muted">Extra costs: {d.about.extras.map((x) => `${x.label}, ${pkr(x.amount)} (${{ approved: 'approved', declined: 'refused', pending: 'not answered' }[x.status]})`).join('; ')}</p>}
          {[['problem', 'Problem'], ['before', 'Before'], ['after', 'After']].map(([k, label]) => d.about?.photos?.[k]?.length > 0 && <PhotoRow key={k} label={label} photos={d.about.photos[k]} />)}
          <label className="adm-field"><span>What did you decide? {d.reportedBy === 'mechanic' ? 'The mechanic' : 'The customer'} sees this.</span><textarea rows={2} value={resolution} onChange={(e) => setResolution(e.target.value)} maxLength={1000} /></label>
          {d.reportedBy !== 'mechanic' && <div className="dispute__refund">
            <label>Refund PKR <input type="number" min={1} max={d.about?.amount || undefined} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" /></label>
            <select value={method} onChange={(e) => setMethod(e.target.value)} aria-label="Refund to">
              <option value="original">to the original payment</option>
              <option value="credit">as MechaSpare credit</option>
            </select>
          </div>}
          <div className="dispute__actions">
            <button type="button" className="adm-btn adm-btn--main" disabled={busy || resolution.trim().length < 5} onClick={() => decide('resolved')}>Resolve{amount ? ` and refund ${pkr(amount)}` : ''}</button>
            <button type="button" className="adm-btn" disabled={busy || resolution.trim().length < 5} onClick={() => decide('rejected')}>Reject</button>
          </div>
        </div>
      )}
    </li>
  );
};

const when = (d) => new Date(d).toLocaleString('en-PK', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const Who = ({ label, p }) => (p ? <span>{label}: <strong>{p.name}</strong>{p.phone && <> <a href={`tel:${p.phone}`}>{p.phone}</a></>}</span> : null);

// Someone pressed the emergency button. Checked twice a minute while this page is open.
const EmergencyAlerts = ({ onChange }) => {
  const { showToast } = useToast();
  const [list, setList] = useState([]);
  const load = () => api.get('/safety/alerts').then((r) => setList(r.data.alerts)).catch(() => {});
  useEffect(() => { load(); const timer = setInterval(load, 30_000); return () => clearInterval(timer); }, []);
  const close = async (a) => {
    if (!window.confirm(`Have you reached ${a.person?.name || 'them'}? This takes the alert off the list.`)) return;
    try { await api.put(`/safety/alerts/${a._id}/close`, {}); showToast('Marked as handled', 'success'); } catch (e) { showToast(errMsg(e, 'Could not save this'), 'error'); }
    load(); onChange();
  };
  return list.map((a) => (
    <section key={a._id} className="adm-alert is-urgent" role="alert">
      <h2><Siren size={20} aria-hidden="true" /> {a.person?.name || 'Someone'} pressed the emergency button</h2>
      <Who label={a.role === 'mechanic' ? 'Mechanic' : 'Customer'} p={a.person} />
      <Who label={a.role === 'mechanic' ? 'Customer' : 'Mechanic'} p={a.other} />
      <span>{a.issue}, {when(a.at)}</span>
      <span><a href={`https://www.google.com/maps?q=${a.coordinates?.join(',')}`} target="_blank" rel="noreferrer">{a.live ? 'Their position on the map' : 'The job’s place on the map'}</a>{a.address && `, ${a.address}`}</span>
      <div className="adm-alert__actions">{a.person?.phone && <a className="adm-btn adm-btn--main" href={`tel:${a.person.phone}`}>Call {a.person.name.split(' ')[0]}</a>}<button type="button" className="adm-btn" onClick={() => close(a)}>Mark as handled</button></div>
    </section>
  ));
};

// Mechanics waited at the car and nobody was there.
const FakeReports = ({ onChange }) => {
  const { showToast } = useToast();
  const [list, setList] = useState([]);
  const load = () => api.get('/job-rules/fake-reports').then((r) => setList(r.data.reports)).catch(() => {});
  useEffect(() => { load(); }, []);
  const settle = async (r, fake) => {
    if (fake && !window.confirm(`Stop ${r.customer?.name || 'this customer'} from booking for 30 days?`)) return;
    try { const { data } = await api.put(`/job-rules/fake-reports/${r._id}`, { fake }); showToast(data.message, 'success'); } catch (e) { showToast(errMsg(e, 'Could not save this'), 'error'); }
    load(); onChange();
  };
  return list.map((r) => (
    <section key={r._id} className="adm-alert">
      <h2>Possible fake request</h2>
      <p>{r.mechanic?.name || 'The mechanic'} waited and nobody was at the car. {r.note && `They wrote: “${r.note}”`}</p>
      <Who label="Customer" p={r.customer} />
      <Who label="Mechanic" p={r.mechanic} />
      <span>{r.issue}, {r.address}, {when(r.at)}</span>
      <span>This customer has {r.customer?.finished || 0} finished {r.customer?.finished === 1 ? 'job' : 'jobs'} and was reported by {r.customer?.reports || 1} {(r.customer?.reports || 1) === 1 ? 'mechanic' : 'mechanics'}.</span>
      <div className="adm-alert__actions"><button type="button" className="adm-btn adm-btn--main" onClick={() => settle(r, true)}>It was fake</button><button type="button" className="adm-btn" onClick={() => settle(r, false)}>Clear the customer</button></div>
    </section>
  ));
};

// Accounts stopped for a while after several late cancellations or fake requests.
const PausedAccounts = () => {
  const { showToast } = useToast();
  const [list, setList] = useState([]);
  const load = () => api.get('/job-rules/pauses').then((r) => setList(r.data.paused)).catch(() => {});
  useEffect(() => { load(); }, []);
  if (!list.length) return null;
  const end = async (u) => {
    try { await api.delete(`/job-rules/pauses/${u._id}`); showToast(`${u.name} can use MechaSpare again`, 'success'); } catch (e) { showToast(errMsg(e, 'Could not end the pause'), 'error'); }
    load();
  };
  return (
    <section className="admin-tool adm-paused">
      <h2>Paused accounts</h2>
      <ul>{list.map((u) => (
        <li key={u._id}><span><strong>{u.name}</strong><small>{u.role === 'mechanic' ? 'Mechanic' : 'Driver'}, {u.phone}, {{ fake: 'reported for a fake request', review: 'on hold for a safety report', rating: 'rating too low, look at their account' }[u.reason] || 'cancelled late several times'}, until {new Date(u.until).toLocaleString('en-PK', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></span>
          <button type="button" className="adm-btn" onClick={() => end(u)}>End pause</button></li>
      ))}</ul>
    </section>
  );
};

// Fees customers owe for cancelling late, and jobs a mechanic cancelled at the car.
const Cancellations = ({ onChange }) => {
  const { showToast } = useToast();
  const [data, setData] = useState({ fees: [], reviews: [] });
  const load = () => api.get('/admin/cancellations').then((r) => setData(r.data)).catch(() => {});
  useEffect(() => { load(); }, []);
  const send = async (j, body) => {
    try { const { data: r } = await api.put(`/admin/cancellations/${j._id}`, body); showToast(r.message, 'success'); } catch (e) { showToast(errMsg(e, 'Could not save this'), 'error'); }
    load(); onChange();
  };
  return (
    <>
      {data.reviews.map((j) => (
        <section key={j._id} className="adm-alert">
          <h2>{j.mechanic?.name || 'A mechanic'} cancelled at the car</h2>
          <p>They wrote: “{j.reason}”</p>
          <Who label="Mechanic" p={j.mechanic} />
          <Who label="Customer" p={j.customer} />
          <span>{j.issue}, {when(j.at)}</span>
          <div className="adm-alert__actions"><button type="button" className="adm-btn adm-btn--main" onClick={() => send(j, { fair: true })}>Good reason</button><button type="button" className="adm-btn" onClick={() => send(j, { fair: false })}>Count it against them</button></div>
        </section>
      ))}
      {data.fees.length > 0 && (
        <section className="admin-tool adm-paused">
          <h2>Cancellation fees to collect</h2>
          <p className="admin-tool__muted">Added to the customer’s next job.</p>
          <ul>{data.fees.map((j) => (
            <li key={j._id}><span><strong>{j.customer?.name || 'Deleted account'}, {pkr(j.fee.amount)}</strong><small>{j.issue}, {when(j.at)}. {j.reason}</small></span>
              {j.fee.status === 'due' && <button type="button" className="adm-btn" onClick={() => send(j, { waive: true })}>Don’t charge it</button>}</li>
          ))}</ul>
        </section>
      )}
    </>
  );
};

export const DisputesPanel = () => {
  const [status, setStatus] = useState('open');
  const [list, setList] = useState(null);
  const refreshCounts = useAdminStore((s) => s.refresh);
  const [settled, setSettled] = useState(0); // a settled report can pause or free an account
  const load = () => api.get('/disputes', { params: { status } }).then((r) => setList(r.data.disputes)).catch(() => setList([]));
  useEffect(() => { setList(null); load(); }, [status]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <EmergencyAlerts onChange={refreshCounts} />
      <FakeReports onChange={() => { refreshCounts(); setSettled((n) => n + 1); }} />
      <Cancellations onChange={refreshCounts} />
      <PausedAccounts key={settled} />
      <div className="adm-bar"><Tabs label="Problems" value={status} onChange={setStatus} options={[['open', 'To settle'], ['resolved', 'Resolved'], ['rejected', 'Rejected']]} /></div>
      {list === null ? <Skeleton /> : list.length === 0 ? (
        <Empty icon={Scale} title={status === 'open' ? 'No problems to settle' : 'Nothing here'}>{status === 'open' ? 'When a customer reports a bad job or order, you decide it here.' : 'Choose another tab to see more.'}</Empty>
      ) : (
        <ul className="disputes">{list.map((d) => (status === 'open'
          ? <DisputeRow key={d._id} d={d} onDone={() => { load(); refreshCounts(); setSettled((n) => n + 1); }} />
          : <li key={d._id} className="dispute"><div className="dispute__summary"><span className="dispute__reason">{REASON[d.reason]}</span><strong>{d.about?.title}</strong><span>{d.resolution}{d.refund?.amount ? ` Refunded ${pkr(d.refund.amount)}${d.refund.method === 'credit' ? ' as credit' : ''}.` : ''}</span></div></li>))}
        </ul>
      )}
    </>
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
    <>
      <section className="admin-tool">
        <header className="admin-tool__head"><h2>New promo code</h2></header>
        <form className="adm-form" onSubmit={create}>
          <label className="adm-field"><span>Code</span><input {...f('code')} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} required maxLength={20} placeholder="EID20" /></label>
          <label className="adm-field"><span>Discount type</span><select {...f('type')}><option value="percent">Percent off</option><option value="fixed">Rupees off</option></select></label>
          <label className="adm-field"><span>{form.type === 'percent' ? 'Percent' : 'Amount (PKR)'}</span><input type="number" min={1} {...f('value')} required /></label>
          <label className="adm-field"><span>Most it can take off (PKR)</span><input type="number" min={0} placeholder="No limit" {...f('maxDiscount')} /></label>
          <label className="adm-field"><span>Smallest order (PKR)</span><input type="number" min={0} placeholder="Any order" {...f('minOrder')} /></label>
          <label className="adm-field"><span>Total uses</span><input type="number" min={1} placeholder="No limit" {...f('usageLimit')} /></label>
          <label className="adm-field"><span>Last day</span><input type="date" {...f('expiresAt')} /></label>
          <label className="adm-field"><span>Note</span><input placeholder="Optional" {...f('description')} maxLength={120} /></label>
          <button type="submit" className="adm-btn adm-btn--main">Create code</button>
        </form>
      </section>
      {promos === null ? <Skeleton rows={2} /> : promos.length === 0 ? <Empty icon={TicketPercent} title="No promo codes yet">Codes you create are listed here, with how often they’ve been used.</Empty> : (
        <ul className="adm-coupons">
          {promos.map((p) => (
            <li key={p._id} className={`adm-coupon ${p.active ? '' : 'is-off'}`}>
              <div className="adm-coupon__off">{p.type === 'percent' ? <><strong>{p.value}%</strong><span>off</span></> : <><span>PKR</span><strong>{Number(p.value).toLocaleString('en-US')}</strong><span>off</span></>}</div>
              <div className="adm-coupon__body">
                <h3>{p.code}</h3>
                {p.description && <p>{p.description}</p>}
                <p className="adm-note">{[p.maxDiscount && p.type === 'percent' && `Up to ${pkr(p.maxDiscount)}`, p.minOrder && `Orders over ${pkr(p.minOrder)}`, p.expiresAt && `Until ${new Date(p.expiresAt).toLocaleDateString('en-PK')}`].filter(Boolean).join('. ') || 'Any order, no end date'}</p>
                <div className="adm-coupon__foot">
                  <span>Used {p.usedCount}{p.usageLimit ? ` of ${p.usageLimit}` : p.usedCount === 1 ? ' time' : ' times'}</span>
                  <button type="button" role="switch" aria-checked={Boolean(p.active)} aria-label={`${p.code} is ${p.active ? 'on' : 'off'}`} className="adm-switch" onClick={() => toggle(p)}><i /></button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
};

// ---------- Settings ----------
const FIELDS = [
  ['commissionPercent', 'MechaSpare fee on each job', '%', 'Shown on mechanics’ statements.'],
  ['minCustomerOffer', 'Lowest price a driver can offer', 'PKR', ''],
  ['cancelLimit', 'Late cancellations before a pause', 'Times', 'In 30 days, for drivers and mechanics. Use 0 for no pauses.'],
  ['guaranteeDays', 'Repair guarantee', 'Days', 'Free repair if the same problem comes back. Use 0 for no guarantee.'],
  ['requestMinutes', 'How long a request stays open', 'Minutes', ''],
  ['offerSeconds', 'How long one offer counts', 'Seconds', ''],
  ['ringSeconds', 'Wait before asking further away', 'Seconds', 'Mechanics within 3 km are asked first, then 6 km, then 10 km.'],
  ['nightPercent', 'Added at night', '%', 'From 10 pm to 6 am.'],
  ['demandPercent', 'Most added when mechanics are short', '%', ''],
  ['vehicleMotorcycle', 'Motorcycle', '% of a car', ''],
  ['vehicleRickshaw', 'Rickshaw', '% of a car', ''],
  ['vehicleSuv', 'SUV or jeep', '% of a car', ''],
  ['vehicleVan', 'Van', '% of a car', ''],
  ['vehicleTruck', 'Truck', '% of a car', ''],
  ['travelFee', 'Customer cancels while the mechanic is on the way', 'PKR', 'Added to their next job.'],
  ['visitFee', 'Customer cancels at the car, or refuses a needed extra cost', 'PKR', ''],
  ['walletMinimum', 'Lowest wallet balance for sending offers', 'PKR', 'Use a minus number to let mechanics owe some money.'],
  ['selfieDays', 'Selfie check', 'Days', 'How often mechanics take a new selfie. Use 0 for only once.'],
  ['priceJumpStart', 'Battery jump start', 'PKR', ''],
  ['priceTyreChange', 'Tyre change', 'PKR', ''],
  ['priceOilChange', 'Oil change', 'PKR', ''],
  ['priceCheckup', 'Car check-up', 'PKR', ''],
  ['priceFitting', 'Fitting, for each different part', 'PKR', 'Booked together with a parts order.'],
  ['towBase', 'Starting price', 'PKR', ''],
  ['towPerKm', 'For each kilometre', 'PKR', ''],
  ['shippingFee', 'Delivery fee', 'PKR', ''],
  ['freeShippingOver', 'Free delivery on orders over', 'PKR', 'Use 0 to always charge for delivery.'],
  ['returnDays', 'Time to return a part', 'Days', 'After it’s delivered. Use 0 for no returns.'],
  ['referralReward', 'Reward for each person', 'PKR', 'Credit for both people when an invited driver finishes their first booking.'],
];
const SETTING_GROUPS = [['Mechanic jobs', ['commissionPercent', 'minCustomerOffer', 'cancelLimit', 'guaranteeDays', 'walletMinimum', 'selfieDays']], ['Requests and offers', ['requestMinutes', 'offerSeconds', 'ringSeconds']], ['Suggested price', ['nightPercent', 'demandPercent', 'vehicleMotorcycle', 'vehicleRickshaw', 'vehicleSuv', 'vehicleVan', 'vehicleTruck']], ['Cancellation fees', ['travelFee', 'visitFee']], ['Set prices (0 hides the job)', ['priceJumpStart', 'priceTyreChange', 'priceOilChange', 'priceCheckup', 'priceFitting']], ['Suggested tow price', ['towBase', 'towPerKm']], ['Parts delivery and returns', ['shippingFee', 'freeShippingOver', 'returnDays']], ['Invite a friend', ['referralReward']]];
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
      const { data } = await api.put('/admin/settings', { ...payload, jobsOff: values.jobsOff || [] });
      setValues(data.settings);
      showToast('Settings saved', 'success');
    } catch (err) { showToast(errMsg(err, 'Could not save settings'), 'error'); } finally { setBusy(false); }
  };
  // Keep whatever is typed but not saved in the prices above.
  const setSaved = (settings) => setValues((v) => ({ ...settings, ...Object.fromEntries(FIELDS.map(([k]) => [k, v[k]])), jobsOff: v.jobsOff }));
  if (values === null) return <Skeleton />;
  if (!values) return <Empty icon={SlidersHorizontal} title="Couldn’t load settings">Refresh the page to try again.</Empty>;
  return (
    <>
    <form className="adm-settings" onSubmit={save}>
      {SETTING_GROUPS.map(([title, keys]) => (
        <section key={title} className="admin-tool">
          <h2>{title}</h2>
          {FIELDS.filter(([k]) => keys.includes(k)).map(([k, label, unit, hint]) => (
            <label key={k} className="adm-setting">
              <span>{label}{hint && <small>{hint}</small>}</span>
              <span className="adm-unit" data-unit={unit}><input type="number" min={k === 'walletMinimum' ? undefined : 0} required value={values[k] ?? ''} onChange={(e) => setValues({ ...values, [k]: e.target.value })} /></span>
            </label>
          ))}
        </section>
      ))}
      <section className="admin-tool">
        <h2>Kinds of help you offer</h2>
        <fieldset className="adm-jobs-on" aria-label="Kinds of help you offer">
          {PROBLEMS.filter((p) => p.id !== 'other').map((p) => {
            const off = (values.jobsOff || []).includes(p.id);
            return <label key={p.id}><input type="checkbox" checked={!off} onChange={() => setValues({ ...values, jobsOff: off ? values.jobsOff.filter((x) => x !== p.id) : [...(values.jobsOff || []), p.id] })} /> {p.label}</label>;
          })}
        </fieldset>
      </section>
      <div className="adm-actions"><button type="submit" className="adm-btn adm-btn--main" disabled={busy}>{busy ? 'Saving…' : 'Save settings'}</button></div>
    </form>
    <div className="adm-settings"><ContactPanel settings={values} onSaved={setSaved} /><TransferAccountsPanel settings={values} onSaved={setSaved} /><TwoStepPanel /><BackupPanel /></div>
    </>
  );
};
