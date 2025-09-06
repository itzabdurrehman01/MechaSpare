import React, { useState } from 'react';
import InputField from '../UI/InputField';
import Button from '../UI/Button';
import './AuthForms.scss';

const ForgotPasswordForm = ({ onBackToLogin }) => {
    const [email, setEmail] = useState('');
    const [message, setMessage] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        // Mock API call
        setMessage(`If an account exists for ${email}, a password reset link has been sent.`);
    };

    return (
        <div className="auth-form">
            <h3>Reset Password</h3>
            {message && <p className="success-message">{message}</p>}
            <form onSubmit={handleSubmit}>
                <InputField
                    label="Email"
                    type="email"
                    name="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                />
                <Button type="submit" variant="primary" fullWidth>Send Reset Link</Button>
            </form>
            <button onClick={onBackToLogin} className="link-button">Back to Login</button>
        </div>
    );
};

export default ForgotPasswordForm;