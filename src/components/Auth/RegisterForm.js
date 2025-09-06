import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { useToast } from '../../contexts/ToastContext';
import InputField from '../UI/InputField';
import Button from '../UI/Button';
import './AuthForms.scss';
import { User, Wrench } from 'lucide-react';
import { validatePassword } from '../../utils/validation';

const RegisterForm = () => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('customer');
  const [isLoading, setIsLoading] = useState(false);

  const { register} = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const handleSubmit = async (e) => {
    e.preventDefault();

    // --- Frontend Validation ---
    if (!validatePassword(password)) {
      showToast('Password must be at least 8 characters long.', 'error');
      return;
    }

    setIsLoading(true);

    try {
      const data = await register({ name, email, password, role });
    showToast('Account created successfully!', 'success');
    
    if (data.user.role === 'mechanic') {
      // --- REDIRECT TO ONBOARDING ---
      navigate('/mechanic/onboarding'); 
    } else {
      navigate('/');
    }
    } catch (err) {
      // If registration fails (e.g., email taken), show the error
      showToast(err.message, 'error');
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
      <InputField label="Password (min. 8 characters)" name="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <Button type="submit" variant="primary" fullWidth disabled={isLoading}>
        {isLoading ? 'Creating Account...' : 'Sign Up'}
      </Button>
    </form>
  );
};

export default RegisterForm;