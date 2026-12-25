// src/pages/AuthPage.js

import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MapPin, HandCoins, Navigation, Wrench } from 'lucide-react';
import LoginForm from '../components/Auth/LoginForm';
import CodeLoginForm from '../components/Auth/CodeLoginForm';
import RegisterForm from '../components/Auth/RegisterForm';
import ForgotPasswordForm from '../components/Auth/ForgotPasswordForm';
import './AuthPage.scss';
import { useT } from '../i18n';
import { isNativeApp, stayGuest } from '../native';

const POINTS = [
  { icon: MapPin, title: 'Help where you are', text: 'Drop a pin and nearby mechanics see your request straight away.' },
  { icon: HandCoins, title: 'You set the price', text: 'Name your offer, compare counter-offers, and pick who comes.' },
  { icon: Navigation, title: 'Track them live', text: 'Watch your mechanic on the map until they reach your car.' },
  { icon: Wrench, title: 'Mechanics earn on their terms', text: 'Go online when you want, choose your jobs and set your prices.' },
];

const AuthPage = () => {
  const t = useT();
  const location = useLocation();
  const navigate = useNavigate();
  // Invite links look like /auth?ref=CODE and open on sign-up.
  const referralCode = (new URLSearchParams(location.search).get('ref') || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 12);
  const asMechanic = new URLSearchParams(location.search).get('as') === 'mechanic'; // the "apply" links
  // Where to go afterwards: the page that asked for sign-in. Only pages of this site.
  const asked = new URLSearchParams(location.search).get('redirect') || '';
  const next = asMechanic ? '/become-a-mechanic' : /^\/(?![/\\])/.test(asked) ? asked : '/';
  const startOnForgot = new URLSearchParams(location.search).has('forgot');
  const startOnSignUp = !!(location.state?.isRegister || referralCode || asMechanic);
  const [mode, setMode] = useState(startOnForgot ? 'forgot' : startOnSignUp ? 'register' : 'login');
  const [email, setEmail] = useState(''); // kept while moving between log in and reset

  useEffect(() => {
    setMode(startOnForgot ? 'forgot' : startOnSignUp ? 'register' : 'login');
  }, [startOnForgot, startOnSignUp, location.key]);

  return (
    <div className="auth">
      <section className="auth__form-side">
        {mode !== 'forgot' && mode !== 'code' && (
          <div className="tabs auth__tabs" role="tablist" aria-label={t('Account')}>
            <button type="button" role="tab" aria-selected={mode === 'login'} className={mode === 'login' ? 'is-on' : ''} onClick={() => setMode('login')}>{t('Log in')}</button>
            <button type="button" role="tab" aria-selected={mode === 'register'} className={mode === 'register' ? 'is-on' : ''} onClick={() => setMode('register')}>{t('Sign up')}</button>
          </div>
        )}

        <div className="auth__form" key={mode}>
          {mode === 'forgot' && <ForgotPasswordForm email={email} onBackToLogin={(e) => { setEmail(e); setMode('login'); }} />}
          {mode === 'login' && <LoginForm next={next} email={email} onForgot={(e) => { setEmail(e); setMode('forgot'); }} onUseCode={(e) => { setEmail(e); setMode('code'); }} />}
          {mode === 'code' && <CodeLoginForm email={email} next={next} onUsePassword={(e) => { setEmail(e); setMode('login'); }} />}
          {mode === 'register' && referralCode && (
            <p className="auth__invite">{t('A friend invited you. Sign up and you’ll both get MechaSpare credit after your first booking.')}</p>
          )}
          {mode === 'register' && <RegisterForm referralCode={referralCode} next={next} />}
        </div>

        {mode === 'login' && (
          <p className="auth__alt">{t('New to MechaSpare?')} <button type="button" className="auth__link" onClick={() => setMode('register')}>{t('Create an account')}</button></p>
        )}
        {mode === 'register' && (
          <p className="auth__alt">{t('Already have an account?')} <button type="button" className="auth__link" onClick={() => setMode('login')}>{t('Log in')}</button></p>
        )}
        {isNativeApp && mode !== 'forgot' && mode !== 'code' && !asked && (
          <button type="button" className="auth__guest" onClick={() => { stayGuest(); navigate('/', { replace: true }); }}>{t('Look around first')}</button>
        )}
      </section>

      <aside className="auth__story" aria-label={t('How MechaSpare works')}>
        <h2>{t('Roadside help, priced by you.')}</h2>
        <ul>
          {POINTS.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <span className="auth__icon"><Icon size={20} /></span>
              <div>
                <strong>{t(title)}</strong>
                <p>{t(text)}</p>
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
