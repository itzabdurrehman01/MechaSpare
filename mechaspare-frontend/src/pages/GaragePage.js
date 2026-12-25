// src/pages/GaragePage.js
// "My cars": every mechanic job and parts order, and reminders, per car.
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Car, Gauge, Wrench, Bell, Trash2, Package, Plus } from 'lucide-react';
import api from '../services/apiService';
import { useGarageStore } from '../stores/garageStore';
import { useT } from '../i18n';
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

const km = (n) => `${Number(n).toLocaleString('en-US')} km`;
const errText = (e, fallback) => e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || e.message || fallback;

// What the meter says. Each new number moves the kilometre reminders to the right day.
const Mileage = ({ car, onSaved }) => {
  const t = useT();
  const { showToast } = useToast();
  const [value, setValue] = useState('');
  const save = async (e) => {
    e.preventDefault();
    if (!value) return;
    try {
      const { data } = await api.put('/garage/mileage', { vehicle: car.vehicle, km: Number(value) });
      onSaved(car.vehicle, data);
      setValue('');
      showToast(t('Saved: {km}', { km: km(data.mileage.km) }), 'success');
    } catch (err) {
      showToast(errText(err, 'Could not save it'), 'error');
    }
  };
  return (
    <form className="garage__mileage" onSubmit={save}>
      <Gauge size={20} aria-hidden="true" />
      <p>{car.mileage ? <><strong>{km(car.mileage.km)}</strong> <span>{t('on {date}, about {km} a month', { date: date(car.mileage.at), km: km(car.mileage.perMonth) })}</span></> : <span>{t('How many kilometres has it done? We use it to remind you on time.')}</span>}</p>
      <input inputMode="numeric" maxLength={7} placeholder={t('Kilometres now')} aria-label={t('Kilometres now')} value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, ''))} />
      <Button type="submit" variant="secondary">{t('Save')}</Button>
    </form>
  );
};

const ReminderForm = ({ vehicle, mileage, onAdded }) => {
  const tr = useT();
  const [byKm, setByKm] = useState(false);
  const [dueKm, setDueKm] = useState('');
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const addKm = async (what, at) => {
    if (!what.trim() || !at) { showToast(tr('Say what, and at how many kilometres'), 'error'); return; }
    try {
      const { data } = await api.post('/garage/reminders', { vehicle, title: what.trim(), dueKm: Number(at) });
      onAdded(data.reminder);
      setTitle(''); setDueKm('');
      showToast(tr('We’ll remind you near {km}, around {date}', { km: km(at), date: date(data.reminder.dueDate) }), 'success');
    } catch (e) {
      showToast(errText(e, 'Could not add the reminder'), 'error');
    }
  };
  const add = async (t = title, d = due) => {
    if (!t.trim() || !d) { showToast('Say what and when', 'error'); return; }
    try {
      const { data } = await api.post('/garage/reminders', { vehicle, title: t.trim(), dueDate: new Date(d).toISOString() });
      onAdded(data.reminder);
      setTitle(''); setDue('');
      showToast(tr('We’ll remind you on {d}', { d: date(d) }), 'success');
    } catch (e) {
      showToast(e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || 'Could not add the reminder', 'error');
    }
  };
  return (
    <div className="garage__remind">
      <div className="garage__quick">
        {mileage && <button type="button" className="chip" onClick={() => addKm('Oil change', mileage.km + 5000)}><Plus size={13} /> {tr('Oil change at {km}', { km: km(mileage.km + 5000) })}</button>}
        {QUICK.map((q) => (
          <button type="button" key={q.title} className="chip" onClick={() => add(q.title, inMonths(q.months))}>
            <Plus size={13} />{' '}{q.months === 1 ? tr('{title} in 1 month', { title: tr(q.title) }) : tr('{title} in {months} months', { title: tr(q.title), months: q.months })}
          </button>
        ))}
      </div>
      <form className="garage__form" onSubmit={(e) => { e.preventDefault(); if (byKm) addKm(title, dueKm); else add(); }}>
        <input aria-label={tr('Reminder')} placeholder={tr('Or your own, e.g. AC gas')} maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
        {mileage && (
          <select aria-label={tr('Remind me by')} value={byKm ? 'km' : 'date'} onChange={(e) => setByKm(e.target.value === 'km')}>
            <option value="date">{tr('On a date')}</option>
            <option value="km">{tr('At kilometres')}</option>
          </select>
        )}
        {byKm && mileage
          ? <input aria-label={tr('Kilometres')} inputMode="numeric" maxLength={7} placeholder={String(mileage.km + 5000)} value={dueKm} onChange={(e) => setDueKm(e.target.value.replace(/\D/g, ''))} />
          : <input aria-label={tr('Date')} type="date" value={due} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDue(e.target.value)} />}
        <Button type="submit" variant="secondary">{tr('Add')}</Button>
      </form>
    </div>
  );
};

const GaragePage = () => {
  const t = useT();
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
  const savedMileage = (vehicle, { mileage, reminders }) => setData((d) => ({
    ...d,
    cars: d.cars.some((c) => c.vehicle === vehicle)
      ? d.cars.map((c) => (c.vehicle === vehicle ? { ...c, mileage, reminders } : c))
      : [...d.cars, { vehicle, jobs: [], spent: 0, reminders, mileage }],
  }));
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
        <h1>{t('My cars')}</h1>
        <p>{t('Every job and part for each car in one place, and reminders so nothing’s missed.')}</p>
      </header>

      {data === null ? <p>{t('Loading…')}</p> : cars.length === 0 ? (
        <div className="empty-state">
          <Car className="empty-icon" />
          <h3>{t('Your garage is empty')}</h3>
          <p>{t('Add your car to get service reminders. Cars also show up here after your first mechanic job.')}</p>
          <Link to="/settings"><Button>{t('Add a car')}</Button></Link>
        </div>
      ) : cars.map((c) => (
        <section className="garage__car" key={c.vehicle}>
          <header>
            <span className="garage__car-icon"><Car size={22} /></span>
            <div>
              <h2>{c.vehicle}</h2>
              <p>{c.jobs.length ? t(c.jobs.length === 1 ? '1 job, {spent} spent, last on {date}' : '{n} jobs, {spent} spent, last on {date}', { n: c.jobs.length, spent: pkr(c.spent), date: date(c.lastService) }) : t('No jobs yet')}</p>
            </div>
            <Link className="garage__book" to="/request-service">{t('Book a mechanic')}</Link>
          </header>

          <Mileage car={c} onSaved={savedMileage} />

          <div className="garage__cols">
            <div>
              <h3><Wrench size={16} />{' '}{t('History')}</h3>
              {c.jobs.length === 0 ? <p className="garage__muted">{t('Nothing yet.')}</p> : (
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
              <h3><Bell size={16} />{' '}{t('Reminders')}</h3>
              {c.reminders.length > 0 && (
                <ul className="garage__reminders">
                  {c.reminders.map((r) => (
                    <li key={r._id} className={r.sentAt ? 'is-sent' : ''}>
                      <div><strong>{t(r.title)}</strong><span>{r.sentAt ? t('Sent {sentAt}', { sentAt: date(r.sentAt) }) : r.dueKm ? t('At {dueKm}, around {dueDate}', { dueKm: km(r.dueKm), dueDate: date(r.dueDate) }) : date(r.dueDate)}</span></div>
                      <button type="button" onClick={() => removeReminder(r)} aria-label={t('Remove {title}', { title: r.title })}><Trash2 size={16} /></button>
                    </li>
                  ))}
                </ul>
              )}
              <ReminderForm vehicle={c.vehicle} mileage={c.mileage} onAdded={addedReminder} />
            </div>
          </div>
        </section>
      ))}

      {data?.parts?.length > 0 && (
        <section className="garage__car">
          <header><span className="garage__car-icon"><Package size={22} /></span><div><h2>{t('Parts you’ve bought')}</h2></div></header>
          <ul className="garage__timeline">
            {data.parts.map((o) => (
              <li key={o._id}>
                <strong>{o.items.map((i) => `${i.name}${i.quantity > 1 ? ` x${i.quantity}` : ''}`).join(', ')}</strong>
                <span>{date(o.at)}, {pkr(o.total)}, {t(o.status)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default GaragePage;
