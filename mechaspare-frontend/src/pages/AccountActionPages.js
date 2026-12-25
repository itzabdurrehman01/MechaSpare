// Pages opened from links in account emails: /reset-password and /verify-email.
import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle, AlertTriangle, KeyRound } from 'lucide-react';
import Card from '../components/UI/Card';
import Button from '../components/UI/Button';
import InputField from '../components/UI/InputField';
import LoadingSpinner from '../components/UI/LoadingSpinner';
import { authService } from '../services/authService';
import '../components/Auth/AuthForms.scss';
import './AccountActionPages.scss';
import { useT } from '../i18n';

const Shell = ({ icon: Icon, tone = 'neutral', title, children }) => {
  const t = useT();
  return (
  <div className="account-action">
    <Card variant="elevated" padding="large">
      <div className={`account-action__icon account-action__icon--${tone}`}>
        <Icon size={28} />
      </div>
      <h1 className="account-action__title">{t(title)}</h1>
      {children}
    </Card>
  </div>
);
};

export const ResetPasswordPage = () => {
  const t = useT();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!token) {
    return (
      <Shell icon={AlertTriangle} tone="error" title={t('Reset link is incomplete')}>
        <p>{t('Open the link from your email again, or request a new one.')}</p>
        <Button fullWidth onClick={() => navigate('/auth?forgot=1')}>{t('Request a new one')}</Button>
      </Shell>
    );
  }

  if (done) {
    return (
      <Shell icon={CheckCircle} tone="success" title={t('Password updated')}>
        <p>{t('You can now sign in with your new password.')}</p>
        <Button fullWidth onClick={() => navigate('/auth')}>{t('Sign in')}</Button>
      </Shell>
    );
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 6) return setError('Use at least 6 characters.');
    if (password !== confirm) return setError("The passwords don't match.");
    setError('');
    setLoading(true);
    try {
      await authService.resetPassword({ token, password });
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Shell icon={KeyRound} title={t('Choose a new password')}>
      <form className="auth-form account-action__form" onSubmit={handleSubmit}>
        {error && <p className="error-message" role="alert">{t(error)}</p>}
        <InputField label={t('New password')} type="password" name="password" value={password}
          onChange={(e) => setPassword(e.target.value)} required autoComplete="new-password" />
        <InputField label={t('Confirm password')} type="password" name="confirm" value={confirm}
          onChange={(e) => setConfirm(e.target.value)} required autoComplete="new-password" />
        <Button type="submit" fullWidth loading={loading}>{t('Update password')}</Button>
      </form>
      <p className="account-action__foot">{t('Link expired?')}{' '}<Link to="/auth?forgot=1">{t('Request a new one')}</Link></p>
    </Shell>
  );
};

export const VerifyEmailPage = () => {
  const t = useT();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';
  const [state, setState] = useState(token ? 'loading' : 'error');
  const [message, setMessage] = useState(token ? '' : 'This verification link is incomplete.');
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return; // tokens are single-use; avoid a double call in StrictMode
    started.current = true;
    authService.verifyEmail(token)
      .then(() => setState('success'))
      .catch((err) => { setState('error'); setMessage(err.message); });
  }, [token]);

  if (state === 'loading') return <LoadingSpinner />;

  return state === 'success' ? (
    <Shell icon={CheckCircle} tone="success" title={t('Email verified')}>
      <p>{t('Thanks — your MechaSpare account is confirmed.')}</p>
      <Button fullWidth onClick={() => navigate('/')}>{t('Continue')}</Button>
    </Shell>
  ) : (
    <Shell icon={AlertTriangle} tone="error" title={t('We couldn\'t verify your email')}>
      <p>{t('{message} The link may have already been used.', { message })}</p>
      <Button fullWidth onClick={() => navigate('/')}>{t('Go to home page')}</Button>
    </Shell>
  );
};
