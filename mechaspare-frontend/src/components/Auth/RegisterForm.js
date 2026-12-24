import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { useToast } from '../../contexts/ToastContext';
import InputField from '../UI/InputField';
import Button from '../UI/Button';
import './AuthForms.scss';
import { User, Wrench } from 'lucide-react';
import { useT } from '../../i18n';
// validation helper not needed; inline checks used

const RegisterForm = ({ referralCode, asMechanic = false }) => {
  const t = useT();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState(asMechanic ? 'mechanic' : 'customer');
  const [isLoading, setIsLoading] = useState(false);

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

    setIsLoading(true);

    try {
      const data = await register({ 
        name: name.trim(), 
        email: email.trim(), 
        password, 
        phone: phone.trim(),
        role, // everyone starts as a customer; this only tells admins who means to apply
        ...(referralCode && role === 'customer' ? { referralCode } : {})
      });
      
      if (data && data.user) {
        showToast('Account created successfully!', 'success');
        
        // Small delay for better UX
        setTimeout(() => {
          // Confirm the phone number next, then carry on where they were going.
          const next = role === 'mechanic' ? '/become-a-mechanic' : '/';
          navigate(data.user.phoneVerified || data.user.phoneRequired === false ? next : `/verify-phone?next=${encodeURIComponent(next)}`);
        }, 500);
      } else {
        throw new Error('Invalid response from server');
      }
    } catch (err) {
      const errorMessage = err.message || 'Registration failed. Please try again.';
      showToast(errorMessage, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="auth-form">
      <h2 className="auth-form__title">Create your account</h2>
       {/* --- NEW ROLE SELECTOR --- */}
      <div className="role-selector">
        <p>{t('Sign up as')}</p>
        <div className="role-options">
          <button 
            type="button" 
            className={role === 'customer' ? 'active' : ''} 
            aria-pressed={role === 'customer'}
            onClick={() => setRole('customer')}
          >
            <User size={18} /> {t('Customer')}
          </button>
          <button 
            type="button" 
            className={role === 'mechanic' ? 'active' : ''} 
            aria-pressed={role === 'mechanic'}
            onClick={() => setRole('mechanic')}
          >
            <Wrench size={18} /> {t('Mechanic')}
          </button>
        </div>
      </div>
      {role === 'mechanic' && (
        <p className="auth-form__note" style={{ marginTop: 0 }}>Next you’ll send us your CNIC and licence. You can take jobs once we’ve checked and approved them.</p>
      )}

      <InputField label={t('Full name')} autoComplete="name" name="name" value={name} onChange={(e) => setName(e.target.value)} required />
      <InputField label={t('Email')} type="email" autoComplete="email" name="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <InputField label={t('Password')} helperText="At least 6 characters" autoComplete="new-password" name="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <InputField label={t('Mobile number')} type="tel" autoComplete="tel" placeholder="03001234567" name="phone" value={phone} onChange={(e) => setPhone(e.target.value)} required />
      <Button type="submit" variant="primary" fullWidth disabled={isLoading}>
        {isLoading ? 'Creating account…' : t('Create account')}
      </Button>
    </form>
  );
};

export default RegisterForm;
