// src/components/Settings/TrustedContacts.js
// Up to 5 people to message from the emergency button.
import React, { useEffect, useState } from 'react';
import { Phone, Trash2 } from 'lucide-react';
import { bookingService } from '../../services/bookingService';
import { useToast } from '../../contexts/ToastContext';
import Button from '../UI/Button';
import { useT } from '../../i18n';
import '../../pages/SettingsPage.scss';

const MOST = 5;

const TrustedContacts = () => {
  const t = useT();
  const { showToast } = useToast();
  const [list, setList] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => { bookingService.trustedContacts().then(setList).catch(() => setList([])); }, []);
  const save = async (next) => {
    setBusy(true);
    try { setList(await bookingService.saveTrustedContacts(next)); setForm({ name: '', phone: '' }); showToast('Saved', 'success'); } catch (e) { showToast(e.message, 'error'); } finally { setBusy(false); }
  };
  if (list === null) return <p>{t('Loading…')}</p>;
  return (
    <div>
      <p className="settings__lead">{t('Family or friends you can message in one tap from the emergency button, with your location and a link to follow the job. Up to 5 people.')}</p>
      {list.length > 0 && (
        <ul className="settings__list">
          {list.map((c) => (
            <li key={c.phone}>
              <Phone size={18} />
              <div><strong>{c.name}</strong><span dir="ltr">{c.phone}</span></div>
              <button type="button" disabled={busy} onClick={() => save(list.filter((x) => x.phone !== c.phone))} aria-label={t('Remove {name}', { name: c.name })}><Trash2 size={17} /></button>
            </li>
          ))}
        </ul>
      )}
      {list.length < MOST && (
        <form className="settings__contact-form" onSubmit={(e) => { e.preventDefault(); save([...list, { name: form.name.trim(), phone: form.phone.trim() }]); }}>
          <input aria-label={t('Their name')} placeholder={t('Their name')} value={form.name} maxLength={60} required onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input aria-label={t('Their mobile number')} type="tel" placeholder="0300 1234567" value={form.phone} required onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Button type="submit" variant="secondary" loading={busy}>{t('Add person')}</Button>
        </form>
      )}
    </div>
  );
};

export default TrustedContacts;
