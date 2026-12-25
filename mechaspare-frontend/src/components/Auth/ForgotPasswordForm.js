import React, { useState } from 'react';
import InputField from '../UI/InputField';
import Button from '../UI/Button';
import { authService } from '../../services/authService';
import './AuthForms.scss';
import { useT } from '../../i18n';

const ForgotPasswordForm = ({ onBackToLogin }) => {
  const t = useT();
    const [email, setEmail] = useState('');
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            await authService.forgotPassword(email.trim());
            // Same wording whether or not the account exists.
            setMessage(t('If an account exists for {x}, a reset link is on its way. It expires in 1 hour.', { x: email.trim() }));
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-form">
            <h3>{t('Reset password')}</h3>
            <p>{t('Enter the email you signed up with and we\'ll send you a link to choose a new password.')}</p>
            {message && <p className="success-message" role="status">{t(message)}</p>}
            {error && <p className="error-message" role="alert">{t(error)}</p>}
            <form onSubmit={handleSubmit}>
                <InputField
                    label={t('Email')}
                    type="email"
                    name="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                />
                <Button type="submit" variant="primary" fullWidth loading={loading}>{t('Send reset link')}</Button>
            </form>
            <button type="button" onClick={onBackToLogin} className="link-button">{t('Back to login')}</button>
        </div>
    );
};

export default ForgotPasswordForm;
