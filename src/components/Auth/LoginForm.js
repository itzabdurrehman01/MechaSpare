// src/components/Auth/LoginForm.js

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { useToast } from '../../contexts/ToastContext';
import InputField from '../UI/InputField';
import Button from '../UI/Button';
import { User, Wrench } from 'lucide-react';
import './AuthForms.scss';

const LoginForm = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('customer');
  const [isLoading, setIsLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);

    try {
      // This correctly passes all three arguments to the context.
      const data = await login(email, password, role);
      showToast('Login Successful!', 'success');
      
      if (data.user.role === 'mechanic') {
        navigate('/mechanic/dashboard');
      } else {
        navigate('/');
      }
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="auth-form">
      <h3>Welcome Back!</h3>
      <div className="role-selector">
        <p>I want to log in as a:</p>
        <div className="role-options">
          <button type="button" className={role === 'customer' ? 'active' : ''} onClick={() => setRole('customer')}><User size={18} /> Customer</button>
          <button type="button" className={role === 'mechanic' ? 'active' : ''} onClick={() => setRole('mechanic')}><Wrench size={18} /> Mechanic</button>
        </div>
      </div>
      <InputField label="Email" name="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <InputField label="Password" type="password" name="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <Button type="submit" variant="primary" fullWidth disabled={isLoading}>
        {isLoading ? 'Logging in...' : 'Login'}
      </Button>
    </form>
  );
};

export default LoginForm;