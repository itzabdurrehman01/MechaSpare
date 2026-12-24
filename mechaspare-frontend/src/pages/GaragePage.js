// src/pages/GaragePage.js
// "My cars": every mechanic job and parts order, and reminders, per car.
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Car, Wrench, Bell, Trash2, Package, Plus } from 'lucide-react';
import api from '../services/apiService';
import { useGarageStore } from '../stores/garageStore';
import { useToast } from '../contexts/ToastContext';
import { pkr } from '../services/bookingService';
import Button from '../components/UI/Button';
import './GaragePage.scss';

const date = (d) => new Date(d).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' });
const inMonths = (n) => { const d = new Date(); d.setMonth(d.getMonth() + n); d.setHours(10, 0, 0, 0); return d; };
const QUICK = [
  { title: 'Oil change', months: 3 },
  { title: 'Tuning', months: 6 },
  { title: 'Brake check', months: 6 },
  { title: 'Insurance renewal', months: 12 },
  { title: 'Token tax', months: 12 },
];

const ReminderForm = ({ vehicle, onAdded }) => {
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const add = async (t = title, d = due) => {
    if (!t.trim() || !d) { showToast('Say what and when', 'error'); return; }
    try {
      const { data } = await api.post('/garage/reminders', { vehicle, title: t.trim(), dueDate: new Date(d).toISOString() });
      onAdded(data.reminder);
      setTitle(''); setDue('');
      showToast(`We’ll remind you on ${date(d)}`, 'success');
    } catch (e) {
      showToast(e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || 'Could not add the reminder', 'error');
    }
  };
  return (
    <div className="garage__remind">
      <div className="garage__quick">
        {QUICK.map((q) => (
          <button type="button" key={q.title} className="chip" onClick={() => add(q.title, inMonths(q.months))}>
            <Plus size={13} /> {q.title} in {q.months} {q.months === 1 ? 'month' : 'months'}
          </button>
        ))}
      </div>
      <form className="garage__form" onSubmit={(e) => { e.preventDefault(); add(); }}>
        <input aria-label="Reminder" placeholder="Or your own, e.g. AC gas" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
        <input aria-label="Date" type="date" value={due} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDue(e.target.value)} />
        <Button type="submit" variant="secondary">Add</Button>
      </form>
    </div>
  );
};

const GaragePage = () => {
  const { showToast } = useToast();
  const savedCars = useGarageStore((s) => s.vehicles);
  const [data, setData] = useState(null);

  useEffect(() => { api.get('/garage').then((r) => setData(r.data)).catch(() => setData({ cars: [], parts: [] })); }, []);

  // Cars from finished jobs, plus cars saved in Settings with no jobs yet.
  const cars = useMemo(() => {
    if (!data) return [];
    const list = [...data.cars];
    (savedCars || []).forEach((v) => {
      const label = [v.make, v.model, v.year].filter(Boolean).join(' ');
      if (!list.some((c) => c.vehicle === label)) list.push({ vehicle: label, jobs: [], spent: 0, reminders: [] });
    });
    return list;
  }, [data, savedCars]);

  const removeReminder = async (r) => {
    await api.delete(`/garage/reminders/${r._id}`).catch(() => {});
    setData((d) => ({ ...d, cars: d.cars.map((c) => ({ ...c, reminders: c.reminders.filter((x) => x._id !== r._id) })) }));
    showToast('Reminder removed', 'success');
  };
  const addedReminder = (r) => setData((d) => {
    const has = d.cars.some((c) => c.vehicle === r.vehicle);
    const carsNext = has
      ? d.cars.map((c) => (c.vehicle === r.vehicle ? { ...c, reminders: [...c.reminders, r].sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate)) } : c))
      : [...d.cars, { vehicle: r.vehicle, jobs: [], spent: 0, reminders: [r] }];
    return { ...d, cars: carsNext };
  });

  return (
    <div className="garage">
      <header className="page-head">
        <h1>My cars</h1>
        <p>Every job and part for each car in one place, and reminders so nothing’s missed.</p>
      </header>

      {data === null ? <p>Loading…</p> : cars.length === 0 ? (
        <div className="empty-state">
          <Car className="empty-icon" />
          <h3>Your garage is empty</h3>
          <p>Add your car to get service reminders. Cars also show up here after your first mechanic job.</p>
          <Link to="/settings"><Button>Add a car</Button></Link>
        </div>
      ) : cars.map((c) => (
        <section className="garage__car" key={c.vehicle}>
          <header>
            <span className="garage__car-icon"><Car size={22} /></span>
            <div>
              <h2>{c.vehicle}</h2>
              <p>{c.jobs.length ? `${c.jobs.length} job${c.jobs.length > 1 ? 's' : ''}, ${pkr(c.spent)} spent, last on ${date(c.lastService)}` : 'No jobs yet'}</p>
            </div>
            <Link className="garage__book" to="/request-service">Book a mechanic</Link>
          </header>

          <div className="garage__cols">
            <div>
              <h3><Wrench size={16} /> History</h3>
              {c.jobs.length === 0 ? <p className="garage__muted">Nothing yet.</p> : (
                <ul className="garage__timeline">
                  {c.jobs.map((j) => (
                    <li key={j._id}>
                      <Link to={`/track/${j._id}`}><strong>{j.issue}</strong></Link>
                      <span>{date(j.at)}{j.mechanic ? `, ${j.mechanic}` : ''}, {pkr(j.price)}{j.rating ? `, ${j.rating}★` : ''}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3><Bell size={16} /> Reminders</h3>
              {c.reminders.length > 0 && (
                <ul className="garage__reminders">
                  {c.reminders.map((r) => (
                    <li key={r._id} className={r.sentAt ? 'is-sent' : ''}>
                      <div><strong>{r.title}</strong><span>{r.sentAt ? `Sent ${date(r.sentAt)}` : date(r.dueDate)}</span></div>
                      <button type="button" onClick={() => removeReminder(r)} aria-label={`Remove ${r.title}`}><Trash2 size={16} /></button>
                    </li>
                  ))}
                </ul>
              )}
              <ReminderForm vehicle={c.vehicle} onAdded={addedReminder} />
            </div>
          </div>
        </section>
      ))}

      {data?.parts?.length > 0 && (
        <section className="garage__car">
          <header><span className="garage__car-icon"><Package size={22} /></span><div><h2>Parts you’ve bought</h2></div></header>
          <ul className="garage__timeline">
            {data.parts.map((o) => (
              <li key={o._id}>
                <strong>{o.items.map((i) => `${i.name}${i.quantity > 1 ? ` x${i.quantity}` : ''}`).join(', ')}</strong>
                <span>{date(o.at)}, {pkr(o.total)}, {o.status}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default GaragePage;
