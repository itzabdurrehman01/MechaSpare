// src/components/Mechanic/WorkingHours.js
// When a mechanic wants to hear about new requests. Off = any time they're online.
import React, { useState } from 'react';
import { bookingService } from '../../services/bookingService';
import { useMechanicStore } from '../../stores/mechanicStore';
import { useToast } from '../../contexts/ToastContext';
import { useT } from '../../i18n';
import Button from '../UI/Button';
import './WorkingHours.scss';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const WorkingHours = ({ initial }) => {
  const t = useT();
  const { showToast } = useToast();
  const reload = useMechanicStore((s) => s.load);
  const [form, setForm] = useState({
    useHours: !!initial?.useHours, start: initial?.workingHours?.start || '08:00', end: initial?.workingHours?.end || '20:00',
    days: initial?.workingDays?.length ? initial.workingDays : DAYS,
  });
  const [busy, setBusy] = useState(false);
  const toggle = (d) => setForm((f) => ({ ...f, days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d] }));
  const save = async (e) => {
    e.preventDefault();
    if (form.useHours && !form.days.length) { showToast('Choose at least one working day', 'error'); return; }
    setBusy(true);
    try {
      await bookingService.saveHours(form.useHours ? { useHours: true, workingHours: { start: form.start, end: form.end }, workingDays: DAYS.filter((d) => form.days.includes(d)) } : { useHours: false });
      showToast('Working hours saved', 'success');
      reload();
    } catch (err) { showToast(err.message, 'error'); } finally { setBusy(false); }
  };
  return (
    <form className="hours" onSubmit={save}>
      <label className="hours__switch">
        <input type="checkbox" checked={form.useHours} onChange={(e) => setForm({ ...form, useHours: e.target.checked })} />
        <span>{t('Only send me requests in my working hours')}</span>
      </label>
      {form.useHours ? (
        <>
          <div className="hours__times">
            <label><span>{t('From')}</span><input type="time" required value={form.start} onChange={(e) => setForm({ ...form, start: e.target.value })} /></label>
            <label><span>{t('Until')}</span><input type="time" required value={form.end} onChange={(e) => setForm({ ...form, end: e.target.value })} /></label>
          </div>
          <fieldset>
            <legend>{t('Days')}</legend>
            {DAYS.map((d) => <button key={d} type="button" aria-pressed={form.days.includes(d)} className={form.days.includes(d) ? 'is-on' : ''} onClick={() => toggle(d)}>{t(d)}</button>)}
          </fieldset>
          {form.end < form.start && <p>{t('This runs past midnight into the next day.')}</p>}
          <p>{t('Bookings for later are sent to you only if they fall in these hours.')}</p>
        </>
      ) : <p>{t('You get requests whenever you’re online, day or night.')}</p>}
      <Button type="submit" variant="secondary" loading={busy}>{t('Save working hours')}</Button>
    </form>
  );
};

export default WorkingHours;
