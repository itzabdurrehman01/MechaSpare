// src/components/Auth/ForgotPasswordForm.js
// Forgotten password: ask for the email, then type its 6-digit code and a new password.
import React, { useEffect, useState } from 'react';
import InputField from '../UI/InputField';
import Button from '../UI/Button';
import { authService } from '../../services/authService';
import { useToast } from '../../contexts/ToastContext';
import './AuthForms.scss';
import { useT } from '../../i18n';

const WAIT = 60; // seconds before another email can be asked for

const ForgotPasswordForm = ({ email: typed = '', onBackToLogin }) => {
  const t = useT();
  const { showToast } = useToast();
  const [email, setEmail] = useState(typed);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (!wait) return undefined;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const run = async (work) => {
    setError('');
    setLoading(true);
    try { await work(); } catch (err) { setError(err.message); } finally { setLoading(false); }
  };
  const send = () => run(async () => {
    await authService.forgotPassword(email.trim());
    setCode('');
    setSent(true);
    setWait(WAIT);
  });
  const change = () => run(async () => {
    if (!/^\d{6}$/.test(code)) throw new Error('Enter the 6-digit code from the email');
    if (password.length < 6) throw new Error('Use at least 6 characters.');
    await authService.resetPassword({ email: email.trim(), code, password });
    showToast('Password changed. Log in with the new one.', 'success');
    onBackToLogin(email.trim());
  });

  return (
    <form className="auth-form" onSubmit={(e) => { e.preventDefault(); if (sent) change(); else send(); }}>
      <h1 className="auth-form__title">{t('Reset password')}</h1>
      {sent
        // The same words whether or not the account exists.
        ? <p className="success-message" role="status">{t('If {email} has an account, we’ve sent it a code. Check spam too. It works for 1 hour.', { email: email.trim() })}</p>
        : <p className="auth-form__note">{t('Enter the email you signed up with. We’ll send you a code to choose a new password.')}</p>}
      {!sent && <InputField label={t('Email')} type="email" name="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />}
      {sent && (
        <>
          <InputField label={t('6-digit code')} name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} required />
          <InputField label={t('New password')} type="password" name="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </>
      )}
      {error && <p className="error-message" role="alert">{t(error)}</p>}
      <Button type="submit" variant="primary" fullWidth loading={loading}>{sent ? t('Change password') : t('Send code')}</Button>
      {sent && (
        <button type="button" className="link-button" disabled={loading || wait > 0} onClick={send}>
          {wait > 0 ? t('Send again in {n} s', { n: wait }) : t('Send again')}
        </button>
      )}
      {sent && <button type="button" className="link-button" onClick={() => { setSent(false); setError(''); setWait(0); }}>{t('Use another email')}</button>}
      <button type="button" className="link-button" onClick={() => onBackToLogin(email.trim())}>{t('Back to login')}</button>
    </form>
  );
};

export default ForgotPasswordForm;
