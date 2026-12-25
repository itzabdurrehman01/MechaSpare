// src/pages/SettingsPage.js

import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Lock, Car, Palette, LifeBuoy, Trash2, Sun, Moon, Plus, Bell, MapPin, Heart, Gift, ShieldAlert } from 'lucide-react';
import ProfilePhoto from '../components/Settings/ProfilePhoto';
import TrustedContacts from '../components/Settings/TrustedContacts';
import VehicleKind from '../components/Booking/VehicleKind';
import { fuelLabel, vehicleTypeLabel } from '../config/requests';
import { SavedPlacesSettings, FavoriteMechanicsSettings } from '../components/Settings/PlacesAndFavorites';
import InviteFriends from '../components/Settings/InviteFriends';
import { useT, useLanguageStore, LANGUAGES } from '../i18n';
import '../components/UI/ReportProblem.scss';
import NotificationsCard from '../components/UI/NotificationsCard';
import PhoneVerify from '../components/Auth/PhoneVerify';
import Button from '../components/UI/Button';
import useAuth from '../hooks/useAuth';
import { useThemeStore } from '../stores/themeStore';
import { useGarageStore } from '../stores/garageStore';
import { accountService } from '../services/accountService';
import { supportService } from '../services/supportService';
import { useToast } from '../contexts/ToastContext';
import './SettingsPage.scss';

const SECTIONS = [
  { id: 'profile', label: 'Your details', icon: User },
  { id: 'vehicles', label: 'Saved cars', icon: Car },
  { id: 'places', label: 'Saved places', icon: MapPin },
  { id: 'favorites', label: 'Favourite mechanics', icon: Heart },
  { id: 'contacts', label: 'Trusted contacts', icon: ShieldAlert },
  { id: 'invite', label: 'Invite friends', icon: Gift },
  { id: 'security', label: 'Password', icon: Lock },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'support', label: 'Support messages', icon: LifeBuoy },
  { id: 'account', label: 'Close account', icon: Trash2 },
];
const MAKES = ['Suzuki', 'Toyota', 'Honda', 'Kia', 'Hyundai', 'Daihatsu', 'Changan', 'MG', 'Nissan', 'Other'];

const Profile = () => {
  const t = useT();
  const { user, updateUser } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState({ name: user?.name || '', phone: user?.phone || '' });
  const [saving, setSaving] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const u = await accountService.updateProfile({ name: form.name.trim(), phone: form.phone.trim() });
      updateUser({ name: u.name, phone: u.phone, phoneVerified: !!u.phoneVerified });
      showToast('Your details are saved', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
    <form onSubmit={save}>
      <h2>{t('Your details')}</h2>
      <ProfilePhoto />
      <div className="form-group"><label htmlFor="s-name">{t('Full name')}</label><input id="s-name" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></div>
      <div className="form-group"><label htmlFor="s-email">{t('Email')}</label><input id="s-email" value={user?.email || ''} disabled /><small className="settings__hint">{t('Contact support to change your email.')}</small></div>
      <div className="form-group"><label htmlFor="s-phone">{t('Mobile number')}</label><input id="s-phone" type="tel" autoComplete="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required /><small className="settings__hint">{t('If you change it, we’ll ask you to confirm the new number.')}</small></div>
      <Button type="submit" loading={saving}>{t('Save details')}</Button>
    </form>
    <div style={{ marginTop: '1.5rem' }}><PhoneVerify /></div>
    </>
  );
};

const Vehicles = () => {
  const t = useT();
  const { vehicles, addVehicle, removeVehicle } = useGarageStore();
  const [form, setForm] = useState({ make: 'Suzuki', model: '', year: '', plate: '', type: 'car', fuel: '' });
  const add = (e) => {
    e.preventDefault();
    if (!form.model.trim() || !/^\d{4}$/.test(form.year)) return;
    addVehicle({ ...form, model: form.model.trim(), plate: form.plate.trim().toUpperCase() });
    setForm({ ...form, model: '', year: '', plate: '' });
  };
  return (
    <div>
      <h2>{t('Saved cars')}</h2>
      <p className="settings__lead">{t('Saved cars appear as one-tap choices when you request a mechanic. They’re kept on this device.')}</p>
      {vehicles.length > 0 && (
        <ul className="settings__cars">
          {vehicles.map((v) => (
            <li key={v.id}>
              <Car size={20} />
              <div><strong>{v.make} {v.model}</strong><span>{[v.year, v.type && v.type !== 'car' && t(vehicleTypeLabel(v.type)), v.fuel && t(fuelLabel(v.fuel)), v.plate].filter(Boolean).join(`${t(',')} `)}</span></div>
              <button type="button" onClick={() => removeVehicle(v.id)} aria-label={t('Remove {make} {model}', { make: v.make, model: v.model })}><Trash2 size={17} /></button>
            </li>
          ))}
        </ul>
      )}
      <form className="settings__car-form" onSubmit={add}>
        <VehicleKind value={form} onChange={setForm} />
        <select aria-label={t('Make')} value={form.make} onChange={(e) => setForm({ ...form, make: e.target.value })}>{MAKES.map((m) => <option key={m} value={m}>{t(m)}</option>)}</select>
        <input aria-label={t('Model')} placeholder={t('Model')} value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} required />
        <input aria-label={t('Year')} placeholder={t('Year')} inputMode="numeric" maxLength={4} value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value.replace(/\D/g, '') })} required />
        <input aria-label={t('Number plate (optional)')} placeholder={t('Plate (optional)')} value={form.plate} onChange={(e) => setForm({ ...form, plate: e.target.value })} />
        <Button type="submit" variant="secondary" leftIcon={<Plus size={16} />}>{t('Add car')}</Button>
      </form>
    </div>
  );
};

const Security = () => {
  const t = useT();
  const { showToast } = useToast();
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [saving, setSaving] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    if (form.next !== form.confirm) { showToast('The new passwords don’t match', 'error'); return; }
    setSaving(true);
    try {
      await accountService.changePassword(form.current, form.next);
      setForm({ current: '', next: '', confirm: '' });
      showToast('Password changed', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };
  return (
    <form onSubmit={save}>
      <h2>{t('Change password')}</h2>
      <div className="form-group"><label htmlFor="p-cur">{t('Current password')}</label><input id="p-cur" type="password" autoComplete="current-password" value={form.current} onChange={(e) => setForm({ ...form, current: e.target.value })} required /></div>
      <div className="form-group"><label htmlFor="p-new">{t('New password')}</label><input id="p-new" type="password" autoComplete="new-password" minLength={6} value={form.next} onChange={(e) => setForm({ ...form, next: e.target.value })} required /><small className="settings__hint">{t('At least 6 characters.')}</small></div>
      <div className="form-group"><label htmlFor="p-con">{t('Repeat new password')}</label><input id="p-con" type="password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm({ ...form, confirm: e.target.value })} required /></div>
      <Button type="submit" loading={saving}>{t('Change password')}</Button>
    </form>
  );
};

const Appearance = () => {
  const t = useT();
  const { lang, setLang } = useLanguageStore();
  const { theme, toggleTheme } = useThemeStore();
  return (
    <div>
      <h2>{t('Appearance')}</h2>
      <div className="settings__themes" role="radiogroup" aria-label={t('Theme')}>
        {[['light', 'Light', Sun], ['dark', 'Dark', Moon]].map(([id, label, Icon]) => (
          <button type="button" key={id} role="radio" aria-checked={theme === id} className={`settings__theme settings__theme--${id} ${theme === id ? 'is-on' : ''}`} onClick={() => theme !== id && toggleTheme()}>
            <span className="settings__theme-preview"><span /><span /><span /></span>
            <span><Icon size={16} /> {t(label)}</span>
          </button>
        ))}
      </div>
      <h2 style={{ marginTop: '1.5rem' }}>{t('Language')}</h2>
      <div className="settings__langs" role="radiogroup" aria-label={t('Language')}>
        {LANGUAGES.map((l) => (
          <button type="button" key={l.id} role="radio" aria-checked={lang === l.id} className={lang === l.id ? 'is-on' : ''} onClick={() => setLang(l.id)} lang={l.id}>{t(l.label)}</button>
        ))}
      </div>
    </div>
  );
};

const SupportMessages = () => {
  const t = useT();
  const [tickets, setTickets] = useState(null);
  useEffect(() => { supportService.mine().then(setTickets).catch(() => setTickets([])); }, []);
  return (
    <div>
      <h2>{t('Support messages')}</h2>
      {tickets === null ? <p className="settings__lead">{t('Loading…')}</p> : tickets.length === 0 ? (
        <p className="settings__lead">{t('You haven’t contacted support yet. Messages you send from the help centre show up here.')}</p>
      ) : (
        <ul className="settings__tickets">
          {tickets.map((t) => (
            <li key={t._id}>
              <div><strong>{t.subject}</strong><span>{t.ticketNumber}, {new Date(t.createdAt).toLocaleDateString('en-PK')}</span></div>
              <span className={`status-badge status-${t.status === 'open' ? 'pending' : t.status === 'resolved' || t.status === 'closed' ? 'completed' : 'in_progress'}`}>{t.status.replace(/_/g, ' ')}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const CloseAccount = () => {
  const t = useT();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [confirmText, setConfirmText] = useState('');
  const close = async () => {
    try {
      await accountService.deactivate();
      logout();
      navigate('/');
      showToast('Your account is closed', 'info');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };
  return (
    <div>
      <h2>{t('Close your account')}</h2>
      <p className="settings__lead">{t('You’ll be logged out and won’t be able to log in again. Your past jobs and orders stay on record for billing and safety. Contact support if you change your mind.')}</p>
      <div className="form-group"><label htmlFor="del">{t('Type CLOSE to confirm')}</label><input id="del" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} /></div>
      <Button variant="danger" disabled={confirmText !== 'CLOSE'} onClick={close}>{t('Close my account')}</Button>
    </div>
  );
};

const SettingsPage = () => {
  const t = useT();
  const [section, setSection] = useState('profile');
  const body = { profile: <Profile />, vehicles: <Vehicles />, places: <SavedPlacesSettings />, favorites: <FavoriteMechanicsSettings />, contacts: <><h2>{t('Trusted contacts')}</h2><TrustedContacts /></>, invite: <InviteFriends />, security: <Security />, notifications: <NotificationsCard />, appearance: <Appearance />, support: <SupportMessages />, account: <CloseAccount /> }[section];
  return (
    <div className="settings">
      <header className="page-head">
        <h1>{t('Settings')}</h1>
        <p>{t('Manage your details, saved cars, notifications and how MechaSpare looks.')}</p>
      </header>
      <div className="settings__layout">
        <nav className="settings__nav" aria-label={t('Settings sections')}>
          {SECTIONS.map(({ id, label, icon: Icon }) => (
            <button type="button" key={id} className={section === id ? 'is-on' : ''} aria-current={section === id ? 'page' : undefined} onClick={() => setSection(id)}>
              <Icon size={18} /> {t(label)}
            </button>
          ))}
        </nav>
        <section className="settings__body panel">{t(body)}</section>
      </div>
    </div>
  );
};

export default SettingsPage;
