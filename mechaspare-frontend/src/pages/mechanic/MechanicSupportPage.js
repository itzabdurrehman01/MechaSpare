import React from 'react';
import Button from '../../components/UI/Button';
import InputField from '../../components/UI/InputField';
// --- IMPORT THE NEW SCSS FILE ---
import './MechanicFormPages.scss';

const MechanicSupportPage = () => (
    <div className="mechanic-form-page">
        <div className="widget">
            <h3>Contact Support</h3>
            <p>If you have any issues with a job, payment, or the app, please describe your issue below and our team will get back to you within 24 hours.</p>
            <form>
                <InputField label="Subject" name="subject" required />
                <div className="form-group">
                    <label>Describe your issue</label>
                    <textarea rows="6" required></textarea>
                </div>
                <Button variant="primary">Submit Ticket</Button>
            </form>
        </div>
    </div>
);

export default MechanicSupportPage;