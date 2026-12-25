// src/components/Auth/CodeLoginForm.js
// Log in without a password: we email a one-time code, they type it here.
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import InputField from '../UI/InputField';
import Button from '../UI/Button';
import useAuth from '../../hooks/useAuth';
import useCountdown from '../../hooks/useCountdown';
import { authService } from '../../services/authService';
import { useToast } from '../../contexts/ToastContext';
import { homeFor } from './LoginForm';
import './AuthForms.scss';
import { useT } from '../../i18n';

const CodeLoginForm = ({ email: typed = '', next = '/', onUsePassword }) => {
  const t = useT();
  const navigate = useNavigate();
  const { loginWithCode } = useAuth();
  const { showToast } = useToast();
  const [email, setEmail] = useState(typed);
  const [sent, setSent] = useState(false);
  const [emailCode, setEmailCode] = useState('');
  const [askApp, setAskApp] = useState(false); // accounts with two-step sign-in
  const [appCode, setAppCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [wait, setWait] = useCountdown();

  const run = async (work) => {
    setError('');
    setLoading(true);
    try { await work(); } catch (err) {
      if (err.twoFactorRequired && !askApp) setAskApp(true);
      else setError(err.message);
    } finally { setLoading(false); }
  };
  const send = () => run(async () => {
    await authService.sendLoginCode(email.trim());
    setEmailCode('');
    setAskApp(false);
    setSent(true);
    setWait(60);
  });
  // "Email me a code" with the email already typed: send it, don't ask for a second press.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !/^\S+@\S+\.\S+$/.test(typed)) return;
    started.current = true;
    send();
  }); // the ref makes it happen once

  const enter = () => run(async () => {
    if (!/^\d{6}$/.test(emailCode)) throw new Error('Enter the 6-digit code from the email');
    const { user } = await loginWithCode(email.trim(), emailCode, askApp ? appCode.trim() : undefined);
    showToast('Login successful!', 'success');
    navigate(homeFor(user, next));
  });

  return (
    <form className="auth-form" onSubmit={(e) => { e.preventDefault(); if (sent) enter(); else send(); }}>
      <h1 className="auth-form__title">{t('Log in with a code')}</h1>
      {sent
        // The same words whether or not the account exists.
        ? <p className="success-message" role="status">{t('If {email} has an account, we’ve sent it a code. Check spam too. It works for 10 minutes.', { email: email.trim() })}</p>
        : <p className="auth-form__note">{t('No password needed. We’ll email you a one-time code.')}</p>}
      {!sent && <InputField label={t('Email')} type="email" name="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />}
      {sent && <InputField label={t('6-digit code')} name="emailCode" inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={emailCode} onChange={(e) => { setEmailCode(e.target.value.replace(/\D/g, '')); setAskApp(false); }} required />}
      {sent && askApp && <InputField label={t('Code from your authenticator app')} name="code" maxLength={12} autoFocus value={appCode} onChange={(e) => setAppCode(e.target.value)} required />}
      {error && <p className="error-message" role="alert">{t(error)}</p>}
      <Button type="submit" variant="primary" fullWidth loading={loading}>{sent ? t('Log in') : t('Send code')}</Button>
      {sent && (
        <button type="button" className="link-button" disabled={loading || wait > 0} onClick={send}>
          {wait > 0 ? t('Send again in {n} s', { n: wait }) : t('Send again')}
        </button>
      )}
      {sent && <button type="button" className="link-button" onClick={() => { setSent(false); setError(''); setWait(0); }}>{t('Use another email')}</button>}
      <button type="button" className="link-button" onClick={() => onUsePassword(email.trim())}>{t('Use my password instead')}</button>
    </form>
  );
};

export default CodeLoginForm;
