// src/components/Booking/Emergency.js
// The emergency button on a job: call for help, tell our team, message someone close.
import React, { useEffect, useState } from 'react';
import { Check, Loader2, MapPin, MessageCircle, Phone, Siren } from 'lucide-react';
import Modal from '../UI/Modal';
import api from '../../services/apiService';
import { bookingService } from '../../services/bookingService';
import { useT } from '../../i18n';
import './Emergency.scss';

const whereAmI = () => new Promise((done) => {
  if (!navigator.geolocation) { done(null); return; }
  navigator.geolocation.getCurrentPosition((p) => done([p.coords.latitude, p.coords.longitude]), () => done(null), { enableHighAccuracy: true, timeout: 6000, maximumAge: 30_000 });
});

const Sheet = ({ job, customer }) => {
  const t = useT();
  const [at, setAt] = useState(null);
  const [link, setLink] = useState('');
  const [contact, setContact] = useState(undefined); // undefined while loading, null when there is none
  const [form, setForm] = useState(null);
  const [told, setTold] = useState(''); // '' | sending | sent
  const [error, setError] = useState('');

  useEffect(() => {
    whereAmI().then(setAt);
    bookingService.emergencyContact().then(setContact).catch(() => setContact(null));
    // Family can follow the job on the map without an account.
    if (customer) api.post(`/share/job/${job._id}`).then((r) => setLink(`${window.location.origin}${r.data.path}`)).catch(() => {});
  }, [job._id, customer]);

  const alertTeam = async () => {
    setTold('sending');
    setError('');
    try {
      await bookingService.sendAlert({ job: job._id, coordinates: at || (await whereAmI()) || undefined });
      setTold('sent');
    } catch (e) { setTold(''); setError(e.message); }
  };
  const saveContact = async (e) => {
    e.preventDefault();
    setError('');
    try { setContact(await bookingService.saveEmergencyContact(form)); setForm(null); } catch (err) { setError(err.message); }
  };

  const spot = at || job.location.coordinates;
  const text = [t('I need help. I am here:'), `https://www.google.com/maps?q=${spot.map((n) => Number(n).toFixed(5)).join(',')}`, link && `${t('Follow my mechanic on the map:')} ${link}`].filter(Boolean).join('\n');
  return (
    <div className="sos">
      <a className="sos__call" href="tel:1122"><Siren size={22} aria-hidden="true" /> <span><strong>{t('Call Rescue 1122')}</strong><small>{t('Injury, fire or accident')}</small></span></a>
      <a className="sos__call" href="tel:15"><Phone size={22} aria-hidden="true" /> <span><strong>{t('Call Police 15')}</strong><small>{t('Threat, theft or violence')}</small></span></a>

      <section>
        {told === 'sent' ? <p className="sos__sent" role="status"><Check size={20} aria-hidden="true" /> {t('Our team has your name, number and location. If you are in danger, call 15 or 1122 too.')}</p> : (
          <>
            <button type="button" onClick={alertTeam} disabled={told === 'sending'}>{told === 'sending' ? <Loader2 className="spin" size={18} /> : <MapPin size={18} aria-hidden="true" />} {t('Alert the MechaSpare team')}</button>
            <p>{t('Sends us your name, number and location so we can call you. We aren’t an emergency service, so call 1122 or 15 first.')}</p>
          </>
        )}
      </section>

      {contact !== undefined && (
        <section>
          {contact && !form && (
            <>
              <a className="sos__msg" href={`https://wa.me/${contact.phone.replace('+', '')}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><MessageCircle size={18} aria-hidden="true" /> {t('WhatsApp {name}', { name: contact.name || contact.phone })}</a>
              <a className="sos__msg" href={`sms:${contact.phone}?body=${encodeURIComponent(text)}`}><MessageCircle size={18} aria-hidden="true" /> {t('Text {name}', { name: contact.name || contact.phone })}</a>
              <button type="button" className="sos__link" onClick={() => setForm({ name: contact.name, phone: contact.phone })}>{t('Change this person')}</button>
            </>
          )}
          {!contact && !form && <button type="button" onClick={() => setForm({ name: '', phone: '' })}><MessageCircle size={18} aria-hidden="true" /> {t('Add someone to message')}</button>}
          {form && (
            <form onSubmit={saveContact}>
              <label><span>{t('Their name')}</span><input value={form.name} maxLength={60} required onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
              <label><span>{t('Their mobile number')}</span><input type="tel" value={form.phone} required placeholder="0300 1234567" onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
              <button type="submit">{t('Save')}</button>
            </form>
          )}
        </section>
      )}
      {error && <p className="sos__error" role="alert">{t(error)}</p>}
    </div>
  );
};

const Emergency = ({ job, customer = false, className = 'sos-open' }) => {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)}><Siren size={16} aria-hidden="true" /> {t('Emergency')}</button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title={t('Emergency')}><Sheet job={job} customer={customer} /></Modal>
    </>
  );
};

export default Emergency;
