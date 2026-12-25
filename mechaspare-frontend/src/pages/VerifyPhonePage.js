// src/pages/VerifyPhonePage.js
// Shown right after sign-up, and when a booking needs a confirmed number.

import React from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import useAuth from '../hooks/useAuth';
import PhoneVerify from '../components/Auth/PhoneVerify';
import { useT } from '../i18n';

const safeNext = (n, role) => (n && n.startsWith('/') && !n.startsWith('//') ? n : role === 'mechanic' ? '/mechanic/dashboard' : '/');

const VerifyPhonePage = () => {
  const t = useT();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const next = safeNext(params.get('next'), user?.role);

  return (
    <div className="page-narrow" style={{ maxWidth: 560, margin: '0 auto', display: 'grid', gap: '1.25rem' }}>
      <header className="page-head">
        <h1>{t('One last step')}</h1>
        <p>{t('Confirming your number lets your mechanic or customer reach you, and keeps fake accounts off MechaSpare.')}</p>
      </header>
      <PhoneVerify onVerified={() => navigate(next, { replace: true })} />
      {!user?.phoneVerified && (
        <p style={{ margin: 0 }}><Link to={next}>{t('Do this later')}</Link> <span style={{ color: 'var(--text-secondary)' }}>{t('(you’ll need it before booking or sending offers)')}</span></p>
      )}
    </div>
  );
};

export default VerifyPhonePage;
