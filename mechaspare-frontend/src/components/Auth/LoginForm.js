// src/components/Auth/LoginForm.js

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { useToast } from '../../contexts/ToastContext';
import InputField from '../UI/InputField';
import Button from '../UI/Button';
import './AuthForms.scss';
import { useT } from '../../i18n';

/** Where each kind of account lands after signing in. */
export const homeFor = (user, next = '/') => ({ mechanic: '/mechanic/dashboard', admin: '/admin' }[user.role] || next);

const LoginForm = ({ adminOnly = false, next = '/', email: typed = '', onForgot, onUseCode }) => {
  const t = useT();
  const [email, setEmail] = useState(typed);
  const [password, setPassword] = useState('');
  // Admins with two-step sign-in are asked for a code after the password.
  const [askCode, setAskCode] = useState(false);
  const [code, setCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const { login } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Frontend validation
    if (!email || !password) {
      showToast('Please fill in all fields', 'error');
      return;
    }

    if (!email.includes('@')) {
      showToast('Please enter a valid email address', 'error');
      return;
    }

    setError('');
    setIsLoading(true);

    try {
      const data = await login(email.trim(), password, adminOnly ? 'admin' : undefined, askCode ? code.trim() : undefined);
      
      if (data && data.user) {
        showToast('Login successful!', 'success');
        
        // At once: a later move could undo a click made in the meantime.
        navigate(homeFor(data.user, next));
      } else {
        throw new Error('Invalid response from server');
      }
    } catch (err) {
      if (err.twoFactorRequired && !askCode) { setAskCode(true); return; }
      setCode('');
      setError(err.message || 'Login failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="auth-form">
      <h1 className="auth-form__title">{adminOnly ? t('Admin sign-in') : t('Welcome back')}</h1>
      {adminOnly && <p className="auth-form__note">{t('For MechaSpare staff. Customers and mechanics log in from the main page.')}</p>}
      <InputField label={t('Email')} type="email" autoComplete="email" name="email" value={email} onChange={(e) => { setEmail(e.target.value); setAskCode(false); }} required />
      <InputField label={t('Password')} type="password" autoComplete="current-password" name="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      {onForgot && <button type="button" className="link-button auth-form__forgot" onClick={() => onForgot(email.trim())}>{t('Forgot your password?')}</button>}
      {askCode && (
        <div className="auth-form__code">
          <InputField label={t('Code from your authenticator app')} name="code" autoComplete="one-time-code" maxLength={12} autoFocus value={code} onChange={(e) => setCode(e.target.value)} required />
          <p className="auth-form__note">{t('Lost your phone? Enter one of your backup codes instead.')}</p>
        </div>
      )}
      {error && <p className="error-message" role="alert">{t(error)}</p>}
      <Button type="submit" variant="primary" fullWidth disabled={isLoading}>
        {isLoading ? t('Logging in…') : t('Log in')}
      </Button>
      {onUseCode && <Button type="button" variant="secondary" fullWidth onClick={() => onUseCode(email.trim())}>{t('Email me a code instead')}</Button>}
    </form>
  );
};

export default LoginForm;
