// src/components/Support/ContactForm.js
// Sends a real support ticket. Signed-in users skip name / email.

import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { useT } from '../../i18n';
import Button from '../UI/Button';
import useAuth from '../../hooks/useAuth';
import { supportService } from '../../services/supportService';
import './ContactForm.scss';

const CATEGORIES = [
  ['general', 'General question'],
  ['service', 'A mechanic job'],
  ['billing', 'Payment or refund'],
  ['technical', 'Problem with the website'],
  ['complaint', 'Complaint'],
  ['suggestion', 'Suggestion'],
];

const ContactForm = ({ defaultCategory = 'general', compact = false }) => {
  const { isAuthenticated, user } = useAuth();
  const t = useT();
  const [form, setForm] = useState({ name: '', email: '', category: defaultCategory, subject: '', message: '' });
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setSending(true);
    try {
      const ticket = await supportService.send(form);
      setSent(ticket);
      setForm({ ...form, subject: '', message: '' });
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return (
      <div className="contact-form contact-form--sent" role="status">
        <CheckCircle2 size={36} />
        <h3>{t('Message sent')}</h3>
        <p>{t('Your reference is')} <strong>{sent.ticketNumber}</strong>{t('.')} {isAuthenticated ? t('We reply by email to {email}, usually within one working day.', { email: user?.email }) : t('We reply by email, usually within one working day.')}</p>
        <button type="button" className="contact-form__again" onClick={() => setSent(null)}>{t('Send another message')}</button>
      </div>
    );
  }

  return (
    <form className={`contact-form ${compact ? 'contact-form--compact' : ''}`} onSubmit={submit}>
      {!isAuthenticated && (
        <div className="contact-form__row">
          <div className="form-group">
            <label htmlFor="cf-name">{t('Your name')}</label>
            <input id="cf-name" autoComplete="name" value={form.name} onChange={set('name')} required />
          </div>
          <div className="form-group">
            <label htmlFor="cf-email">{t('Email')}</label>
            <input id="cf-email" type="email" autoComplete="email" value={form.email} onChange={set('email')} required />
          </div>
        </div>
      )}
      <div className="form-group">
        <label htmlFor="cf-cat">{t("What's it about?")}</label>
        <select id="cf-cat" value={form.category} onChange={set('category')}>
          {CATEGORIES.map(([v, l]) => <option key={v} value={v}>{t(l)}</option>)}
        </select>
      </div>
      <div className="form-group">
        <label htmlFor="cf-subject">{t('Subject')}</label>
        <input id="cf-subject" value={form.subject} onChange={set('subject')} maxLength={200} required />
      </div>
      <div className="form-group">
        <label htmlFor="cf-msg">{t('Message')}</label>
        <textarea id="cf-msg" rows={compact ? 5 : 6} value={form.message} onChange={set('message')} maxLength={2000} required
          placeholder={t("Include your order or job details if it's about one.")} />
      </div>
      {error && <p className="error-state" role="alert">{t(error)}</p>}
      <Button type="submit" size="large" loading={sending}>{t('Send message')}</Button>
    </form>
  );
};

export default ContactForm;
