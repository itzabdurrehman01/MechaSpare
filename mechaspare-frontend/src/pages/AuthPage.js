// src/pages/AuthPage.js

import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { MapPin, HandCoins, Navigation, Wrench } from 'lucide-react';
import LoginForm from '../components/Auth/LoginForm';
import RegisterForm from '../components/Auth/RegisterForm';
import ForgotPasswordForm from '../components/Auth/ForgotPasswordForm';
import './AuthPage.scss';

const POINTS = [
  { icon: MapPin, title: 'Help where you are', text: 'Drop a pin and nearby mechanics see your request straight away.' },
  { icon: HandCoins, title: 'You set the price', text: 'Name your offer, compare counter-offers, and pick who comes.' },
  { icon: Navigation, title: 'Track them live', text: 'Watch your mechanic on the map until they reach your car.' },
  { icon: Wrench, title: 'Mechanics earn on their terms', text: 'Go online when you want, choose your jobs and set your prices.' },
];

const AuthPage = () => {
  const location = useLocation();
  const [mode, setMode] = useState(location.state?.isRegister ? 'register' : 'login');

  useEffect(() => {
    setMode(location.state?.isRegister ? 'register' : 'login');
  }, [location.state]);

  return (
    <div className="auth">
      <section className="auth__form-side">
        {mode !== 'forgot' && (
          <div className="tabs auth__tabs" role="tablist" aria-label="Account">
            <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'is-on' : ''} onClick={() => setMode('login')}>Log in</button>
            <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'is-on' : ''} onClick={() => setMode('register')}>Sign up</button>
          </div>
        )}

        <div className="auth__form" key={mode}>
          {mode === 'forgot' && <ForgotPasswordForm onBackToLogin={() => setMode('login')} />}
          {mode === 'login' && <LoginForm />}
          {mode === 'register' && <RegisterForm />}
        </div>

        {mode === 'login' && (
          <p className="auth__alt">
            <button type="button" className="auth__link" onClick={() => setMode('forgot')}>Forgot your password?</button>
          </p>
        )}
        {mode === 'login' && (
          <p className="auth__alt">New to MechaSpare? <button type="button" className="auth__link" onClick={() => setMode('register')}>Create an account</button></p>
        )}
        {mode === 'register' && (
          <p className="auth__alt">Already have an account? <button type="button" className="auth__link" onClick={() => setMode('login')}>Log in</button></p>
        )}
      </section>

      <aside className="auth__story" aria-label="How MechaSpare works">
        <h2>Roadside help, priced by you.</h2>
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

export default AuthPage;
