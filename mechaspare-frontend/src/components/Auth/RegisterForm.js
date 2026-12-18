import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { useToast } from '../../contexts/ToastContext';
import InputField from '../UI/InputField';
import Button from '../UI/Button';
import './AuthForms.scss';
import { User, Wrench } from 'lucide-react';
// validation helper not needed; inline checks used

const RegisterForm = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('customer');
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
        role, 
        phone: phone.trim() 
      });
      
      if (data && data.user) {
        showToast('Account created successfully!', 'success');
        
        // Small delay for better UX
        setTimeout(() => {
          if (data.user.role === 'mechanic') {
            navigate('/mechanic/onboarding'); 
          } else {
            navigate('/');
          }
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
      <h3>Create Your Account</h3>
       {/* --- NEW ROLE SELECTOR --- */}
      <div className="role-selector">
        <p>I want to sign up as a:</p>
        <div className="role-options">
          <button 
            type="button" 
            className={role === 'customer' ? 'active' : ''} 
            onClick={() => setRole('customer')}
          >
            <User size={18} /> Customer
          </button>
          <button 
            type="button" 
            className={role === 'mechanic' ? 'active' : ''} 
            onClick={() => setRole('mechanic')}
          >
            <Wrench size={18} /> Mechanic
          </button>
        </div>
      </div>

      <InputField label="Full Name" name="name" value={name} onChange={(e) => setName(e.target.value)} required />
      <InputField label="Email" name="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <InputField label="Password (min. 6 characters)" name="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <InputField label="Phone (PK format e.g. 03XXXXXXXXX)" name="phone" value={phone} onChange={(e) => setPhone(e.target.value)} required />
      <Button type="submit" variant="primary" fullWidth disabled={isLoading}>
        {isLoading ? 'Creating Account...' : 'Sign Up'}
      </Button>
    </form>
  );
};

export default RegisterForm;
