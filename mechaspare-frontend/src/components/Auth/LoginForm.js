// src/components/Auth/LoginForm.js

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { useToast } from '../../contexts/ToastContext';
import InputField from '../UI/InputField';
import Button from '../UI/Button';
import { User, Wrench } from 'lucide-react';
import './AuthForms.scss';
import { useT } from '../../i18n';

const LoginForm = ({ adminOnly = false }) => {
  const t = useT();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState(adminOnly ? 'admin' : 'customer');
  // Admins with two-step sign-in are asked for a code after the password.
  const [askCode, setAskCode] = useState(false);
  const [code, setCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);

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

    setIsLoading(true);

    try {
      const data = await login(email.trim(), password, role, askCode ? code.trim() : undefined);
      
      if (data && data.user) {
        showToast('Login successful!', 'success');
        
        // Small delay for better UX
        setTimeout(() => {
          if (data.user.role === 'mechanic') {
            navigate('/mechanic/dashboard');
          } else if (data.user.role === 'admin') {
            navigate('/admin');
          } else if (role === 'mechanic') {
            navigate('/become-a-mechanic'); // still applying
          } else {
            // Return to the page that asked for sign-in; only same-site paths.
            const target = new URLSearchParams(window.location.search).get('redirect');
            navigate(target && target.startsWith('/') && !target.startsWith('//') ? target : '/');
          }
        }, 500);
      } else {
        throw new Error('Invalid response from server');
      }
    } catch (err) {
      if (err.twoFactorRequired && !askCode) { setAskCode(true); return; }
      setCode('');
      showToast(err.message || 'Login failed. Please try again.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="auth-form">
      <h2 className="auth-form__title">{adminOnly ? 'Admin sign-in' : t('Welcome back')}</h2>
      {adminOnly ? (
        <p className="auth-form__note">For MechaSpare staff. Customers and mechanics log in from the main page.</p>
      ) : (
      <div className="role-selector">
        <p>{t('Log in as')}</p>
        <div className="role-options">
          <button type="button" className={role === 'customer' ? 'active' : ''} aria-pressed={role === 'customer'} onClick={() => setRole('customer')}><User size={18} /> {t('Customer')}</button>
          <button type="button" className={role === 'mechanic' ? 'active' : ''} aria-pressed={role === 'mechanic'} onClick={() => setRole('mechanic')}><Wrench size={18} /> {t('Mechanic')}</button>
        </div>
      </div>
      )}
      <InputField label={t('Email')} type="email" autoComplete="email" name="email" value={email} onChange={(e) => { setEmail(e.target.value); setAskCode(false); }} required />
      <InputField label={t('Password')} type="password" autoComplete="current-password" name="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      {askCode && (
        <div className="auth-form__code">
          <InputField label="Code from your authenticator app" name="code" autoComplete="one-time-code" maxLength={12} autoFocus value={code} onChange={(e) => setCode(e.target.value)} required />
          <p className="auth-form__note">Lost your phone? Enter one of your backup codes instead.</p>
        </div>
      )}
      <Button type="submit" variant="primary" fullWidth disabled={isLoading}>
        {isLoading ? 'Logging in…' : t('Log in')}
      </Button>
    </form>
  );
};

export default LoginForm;