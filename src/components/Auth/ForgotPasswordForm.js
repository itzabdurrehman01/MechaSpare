import React, { useState } from 'react';
import InputField from '../UI/InputField';
import Button from '../UI/Button';
import { authService } from '../../services/authService';
import './AuthForms.scss';

const ForgotPasswordForm = ({ onBackToLogin }) => {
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
            setMessage(`If an account exists for ${email.trim()}, a reset link is on its way. It expires in 1 hour.`);
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-form">
            <h3>Reset password</h3>
            <p>Enter the email you signed up with and we'll send you a link to choose a new password.</p>
            {message && <p className="success-message" role="status">{message}</p>}
            {error && <p className="error-message" role="alert">{error}</p>}
            <form onSubmit={handleSubmit}>
                <InputField
                    label="Email"
                    type="email"
                    name="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                />
                <Button type="submit" variant="primary" fullWidth loading={loading}>Send reset link</Button>
            </form>
            <button type="button" onClick={onBackToLogin} className="link-button">Back to login</button>
        </div>
    );
};

export default ForgotPasswordForm;
