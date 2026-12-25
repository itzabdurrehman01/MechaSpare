// src/pages/AdminLoginPage.js
// Sign-in for MechaSpare staff. Only admin accounts get through.

import React, { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ShieldCheck, Users, ClipboardList, PackageCheck } from 'lucide-react';
import useAuth from '../hooks/useAuth';
import LoginForm from '../components/Auth/LoginForm';
import ForgotPasswordForm from '../components/Auth/ForgotPasswordForm';
import './AuthPage.scss';

const POINTS = [
  { icon: ShieldCheck, title: 'Approve mechanics', text: 'Check new mechanics before they can see requests.' },
  { icon: ClipboardList, title: 'Watch every job', text: 'Follow service requests from booking to payment.' },
  { icon: PackageCheck, title: 'Run the parts shop', text: 'Ship orders, manage stock and upload part photos.' },
  { icon: Users, title: 'Answer support', text: 'Reply to customers and mechanics from one inbox.' },
];

const AdminLoginPage = () => {
  const { isAuthenticated, user } = useAuth();
  const [forgot, setForgot] = useState(false);
  const [email, setEmail] = useState('');
  const show = (isForgot) => (typed) => { setEmail(typed); setForgot(isForgot); };
  if (isAuthenticated && user?.role === 'admin') return <Navigate to="/admin" replace />;

  return (
    <div className="auth auth--admin">
      <section className="auth__form-side">
        <div className="auth__form">
          {forgot
            ? <ForgotPasswordForm email={email} onBackToLogin={show(false)} />
            : <LoginForm adminOnly email={email} onForgot={show(true)} />}
        </div>
        <p className="auth__alt">Not staff? <Link to="/auth" className="auth__link">Log in as a customer or mechanic</Link></p>
      </section>

      <aside className="auth__story" aria-label="What the admin portal is for">
        <h2>Admin portal</h2>
        <ul>
          {POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <span className="auth__icon"><Icon size={20} /></span>
              <div>
                <strong>{title}</strong>
                <p>{text}</p>
              </div>
            </li>
          ))}
        </ul>
        <div className="hazard-band" role="presentation" />
      </aside>
    </div>
  );
};

export default AdminLoginPage;
