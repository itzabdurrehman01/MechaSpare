import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { useToast } from '../../contexts/ToastContext';
import InputField from '../UI/InputField';
import Button from '../UI/Button';
import './AuthForms.scss';
import { useT } from '../../i18n';
// validation helper not needed; inline checks used

const RegisterForm = ({ referralCode, next = '/' }) => {
  const t = useT();
  const applying = next === '/become-a-mechanic';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const { register} = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Frontend Validation
    if (!name || !email || !password || !phone) {
      showToast('Please fill in all required fields', 'error');
      return;
    }

    if (name.trim().length < 2) {
      showToast('Name must be at least 2 characters long', 'error');
      return;
    }

    if (!email.includes('@') || !email.includes('.')) {
      showToast('Please enter a valid email address', 'error');
      return;
    }

    if (password.length < 6) {
      showToast('Password must be at least 6 characters long', 'error');
      return;
    }

    if (phone.trim().length < 10) {
      showToast('Please enter a valid phone number', 'error');
      return;
    }

    setError('');
    setIsLoading(true);

    try {
      const data = await register({ 
        name: name.trim(), 
        email: email.trim(), 
        password, 
        phone: phone.trim(),
        // Everyone starts as a customer; this only tells admins who means to apply.
        role: applying ? 'mechanic' : 'customer',
        ...(referralCode ? { referralCode } : {})
      });
      
      if (data && data.user) {
        showToast('Account created successfully!', 'success');
        
        // Confirm the phone number next, then carry on where they were going.
        navigate(data.user.phoneVerified || data.user.phoneRequired === false ? next : `/verify-phone?next=${encodeURIComponent(next)}`);
      } else {
        throw new Error('Invalid response from server');
      }
    } catch (err) {
      const errorMessage = err.message || 'Registration failed. Please try again.';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="auth-form">
      <h1 className="auth-form__title">{t('Create your account')}</h1>
      {applying && (
        <p className="auth-form__note">{t('First create your account. Next you’ll send your details, documents and a work demo for our team to check.')}</p>
      )}

      <InputField label={t('Full name')} autoComplete="name" name="name" value={name} onChange={(e) => setName(e.target.value)} required />
      <InputField label={t('Email')} type="email" autoComplete="email" name="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <InputField label={t('Password')} helperText={t('At least 6 characters')} autoComplete="new-password" name="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <InputField label={t('Mobile number')} type="tel" autoComplete="tel" placeholder="03001234567" name="phone" value={phone} onChange={(e) => setPhone(e.target.value)} required />
      {error && <p className="error-message" role="alert">{t(error)}</p>}
      <Button type="submit" variant="primary" fullWidth disabled={isLoading}>
        {isLoading ? t('Creating account…') : t('Create account')}
      </Button>
    </form>
  );
};

export default RegisterForm;
