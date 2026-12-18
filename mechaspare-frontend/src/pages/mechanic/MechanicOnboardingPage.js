// src/pages/mechanic/MechanicOnboardingPage.js
import React from 'react';
import { Clock, CheckCircle } from 'lucide-react';
import './MechanicOnboardingPage.scss';

const MechanicOnboardingPage = ({ status = 'review' }) => {
    return (
        <div className="mechanic-onboarding-page">
            <div className="onboarding-card">
                {status === 'review' ? (
                    <>
                        <Clock size={60} className="icon-pending" />
                        <h2>Profile Under Review</h2>
                        <p>Thank you for registering! Your profile and documents are currently being verified by our team. This usually takes 24-48 hours. We will notify you via email once your account is approved.</p>
                    </>
                ) : (
                    <>
                        <CheckCircle size={60} className="icon-approved" />
                        <h2>Welcome to MechaSpare!</h2>
                        <p>Your profile has been approved. You are now ready to start accepting jobs. Head to your dashboard to see available requests in your area.</p>
                    </>
                )}
            </div>
        </div>
    );
};

export default MechanicOnboardingPage;