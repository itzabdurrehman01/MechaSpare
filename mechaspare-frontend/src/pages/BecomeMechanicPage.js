// src/pages/BecomeMechanicPage.js
// Apply to become a mechanic: details, documents, send. The account stays a
// customer account until our team approves it.
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BadgeCheck, CircleX, Clock3, CreditCard, FileText, Loader2, Smartphone, Wrench } from 'lucide-react';
import useAuth from '../hooks/useAuth';
import { useToast } from '../contexts/ToastContext';
import { useT } from '../i18n';
import { applicationService } from '../services/applicationService';
import { disconnectSocket } from '../services/realtime';
import IdDocuments from '../components/Mechanic/IdDocuments';
import InputField from '../components/UI/InputField';
import Button from '../components/UI/Button';
import './InfoPages.scss';
import './BecomeMechanicPage.scss';

const SPECIALTIES = ['Engine', 'Brakes', 'Electrical', 'Transmission', 'Suspension', 'AC', 'General'];
const BLANK = { cnicNumber: '', licenseNumber: '', specialties: [], experience: '', minPrice: '', workSummary: '' };
const NEEDS = [
  [CreditCard, 'Your CNIC', 'The number, and clear photos of the front and back'],
  [FileText, 'Your licence', 'A driving or trade licence, with its number'],
  [Wrench, 'A work demo', 'A photo or short video of you doing a repair, and a few words about it'],
  [Smartphone, 'A mobile number', 'So we can reach you about your application'],
];

/** 6110112345671 becomes 61101-1234567-1 while typing. */
const formatCnic = (v) => {
  const d = v.replace(/\D/g, '').slice(0, 13);
  return [d.slice(0, 5), d.slice(5, 12), d.slice(12)].filter(Boolean).join('-');
};

const SignedOut = () => (
  <section className="apply__card">
    <h2>What you’ll need</h2>
    <ul className="apply__needs">
      {NEEDS.map(([Icon, title, text]) => (
        <li key={title}><Icon size={22} aria-hidden="true" /><div><strong>{title}</strong><span>{text}</span></div></li>
      ))}
    </ul>
    <div className="apply__actions">
      <Link to="/auth?as=mechanic" className="info-cta">Create an account</Link>
      <Link to="/auth?redirect=/become-a-mechanic">I already have an account</Link>
    </div>
  </section>
);

const DetailsForm = ({ details, onSaved }) => {
  const { showToast } = useToast();
  const [form, setForm] = useState(() => ({ ...BLANK, ...(details || {}), cnicNumber: formatCnic(details?.cnicNumber || '') }));
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: key === 'cnicNumber' ? formatCnic(e.target.value) : e.target.value }));
  const toggle = (s) => setForm((f) => ({ ...f, specialties: f.specialties.includes(s) ? f.specialties.filter((x) => x !== s) : [...f.specialties, s] }));

  const save = async (e) => {
    e.preventDefault();
    if (!form.specialties.length) { showToast('Choose at least one thing you repair', 'error'); return; }
    setBusy(true);
    try {
      onSaved(await applicationService.save({ ...form, experience: Number(form.experience), minPrice: Number(form.minPrice) }));
      showToast('Details saved', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="apply__card" onSubmit={save}>
      <h2>1. Your details</h2>
      <div className="apply__fields">
        <InputField label="CNIC number" name="cnicNumber" inputMode="numeric" autoComplete="off" placeholder="61101-1234567-1" value={form.cnicNumber} onChange={set('cnicNumber')} required />
        <InputField label="Licence number" name="licenseNumber" autoComplete="off" maxLength={20} value={form.licenseNumber} onChange={set('licenseNumber')} required />
        <InputField label="Years of experience" name="experience" type="number" min={0} max={50} value={form.experience} onChange={set('experience')} required />
        <InputField label="Lowest price for a visit (PKR)" name="minPrice" type="number" min={100} max={100000} value={form.minPrice} onChange={set('minPrice')} required />
      </div>
      <fieldset className="apply__skills">
        <legend>What do you repair?</legend>
        {SPECIALTIES.map((s) => (
          <button key={s} type="button" aria-pressed={form.specialties.includes(s)} className={form.specialties.includes(s) ? 'is-on' : ''} onClick={() => toggle(s)}>{s}</button>
        ))}
      </fieldset>
      <div className="apply__work">
        <label htmlFor="workSummary">Describe a repair you’ve done</label>
        <textarea id="workSummary" name="workSummary" rows={4} minLength={20} maxLength={500} required value={form.workSummary} onChange={set('workSummary')} placeholder="For example: replaced the brake pads and discs on a 2015 Corolla, then road tested it." />
        <span>{form.workSummary.trim().length < 20 ? 'At least 20 characters' : `${form.workSummary.length} of 500`}</span>
      </div>
      <Button type="submit" variant={details ? 'secondary' : 'primary'} disabled={busy}>{busy ? 'Saving…' : 'Save details'}</Button>
    </form>
  );
};

const BecomeMechanicPage = () => {
  const t = useT();
  const { user, isAuthenticated, updateUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [app, setApp] = useState(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const isCustomer = isAuthenticated && user?.role === 'customer';
  const needsPhone = isCustomer && user.phoneRequired && !user.phoneVerified;

  const load = useCallback(() => {
    if (!isCustomer) return;
    setError('');
    applicationService.get().then(setApp).catch((e) => setError(e.message));
  }, [isCustomer]);
  useEffect(() => { load(); }, [load]);
  // Notice an approval when they come back to this page.
  const waiting = app?.status === 'pending';
  useEffect(() => {
    if (!waiting) return undefined;
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [waiting, load]);

  const onDocuments = useCallback((documents) => setApp((a) => (a ? { ...a, documents } : a)), []);

  const submit = async () => {
    setSending(true);
    try {
      setApp(await applicationService.submit());
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setSending(false);
    }
  };

  const openPortal = () => {
    disconnectSocket(); // reconnects as a mechanic
    updateUser({ role: 'mechanic' });
    navigate('/mechanic/dashboard');
  };

  const editing = app && ['none', 'draft', 'rejected'].includes(app.status);
  const saved = !!(app?.details?.cnicNumber && app.details.workSummary);
  const docsReady = (app?.documents || []).filter((d) => d.required).every((d) => ['pending', 'approved'].includes(d.status));
  const docProblem = waiting && app.documents.some((d) => d.status === 'rejected');

  return (
    <div className="apply">
      <header className="page-head">
        <h1>{t('Become a mechanic')}</h1>
        <p>We check every mechanic’s CNIC, licence and work before they can see requests or send offers.</p>
      </header>

      {!isAuthenticated && <SignedOut />}
      {isAuthenticated && !isCustomer && <section className="apply__card"><p>You’re signed in as an admin. Mechanics apply from their own account.</p></section>}
      {needsPhone && (
        <section className="apply__card">
          <h2>Confirm your phone first</h2>
          <p>We’ll text you a code, then you can fill in your application.</p>
          <Link to="/verify-phone?next=/become-a-mechanic" className="info-cta">Confirm my phone</Link>
        </section>
      )}
      {isCustomer && error && <section className="apply__card" role="alert"><p>{error}</p><Button variant="secondary" onClick={load}>Try again</Button></section>}
      {isCustomer && !needsPhone && !app && !error && <p role="status"><Loader2 className="spin" size={18} /> Loading your application…</p>}

      {!needsPhone && app?.status === 'rejected' && (
        <section className="apply__status is-bad" role="status">
          <CircleX size={28} aria-hidden="true" />
          <div><h2>Your application needs changes</h2><p>{app.reason || 'Check your details and documents.'} Correct it below and send it again.</p></div>
        </section>
      )}
      {waiting && (
        <section className={`apply__status ${docProblem ? 'is-bad' : ''}`} role="status">
          <Clock3 size={28} aria-hidden="true" />
          <div>
            <h2>{docProblem ? 'We need a new copy of a document' : 'We’re checking your application'}</h2>
            <p>{docProblem ? 'Upload it again below. You don’t need to send the application again.' : 'We’ll let you know when it’s decided. Until then you can keep using MechaSpare as a customer.'}</p>
          </div>
        </section>
      )}
      {app?.status === 'approved' && (
        <section className="apply__status is-ok" role="status">
          <BadgeCheck size={28} aria-hidden="true" />
          <div><h2>You’re approved</h2><p>Your account is now a mechanic account.</p><Button variant="primary" onClick={openPortal}>Open the mechanic portal</Button></div>
        </section>
      )}

      {!needsPhone && editing && <DetailsForm details={app.details?.cnicNumber ? app.details : null} onSaved={setApp} />}
      {!needsPhone && ((editing && saved) || waiting) && (
        <section className="apply__card">
          {editing && <h2>2. Your documents and work demo</h2>}
          <IdDocuments onChange={onDocuments} />
        </section>
      )}
      {!needsPhone && editing && !saved && <p className="apply__next">Save your details to add your documents and work demo.</p>}
      {!needsPhone && editing && saved && (
        <section className="apply__card">
          <h2>3. Send your application</h2>
          <p>Once you’re approved, this account becomes a mechanic account. To book help or buy parts for yourself after that, use a separate customer account.</p>
          <Button variant="primary" onClick={submit} disabled={sending || !docsReady}>{sending ? 'Sending…' : 'Send application'}</Button>
          {!docsReady && <p className="apply__next">Upload your CNIC (front and back), licence and work demo to send it.</p>}
        </section>
      )}
    </div>
  );
};

export default BecomeMechanicPage;
