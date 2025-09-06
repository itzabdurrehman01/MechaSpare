import React from 'react';
import Button from '../../components/UI/Button';
import InputField from '../../components/UI/InputField';
import { CheckCircle } from 'lucide-react';
// --- IMPORT THE NEW SCSS FILE ---
import './MechanicFormPages.scss';

const MechanicProfilePage = () => (
    <div className="mechanic-form-page">
        <div className="form-grid">
            <div className="widget">
                <h3>Public Profile Information</h3>
                <form>
                    <InputField label="Your Name" defaultValue="Zain Ahmed" />
                    <InputField label="Workshop Name" placeholder="Zain's Auto Repair" />
                    <InputField label="Specialties (comma-separated)" defaultValue="Toyota, Honda, Engine Repair, Brakes" />
                    <div className="form-group">
                        <label>Profile Picture</label>
                        <input type="file" />
                    </div>
                    <Button>Save Changes</Button>
                </form>
            </div>
            <div className="widget status-card">
                <h3>Verification Status</h3>
                <div className="icon-wrapper green"><CheckCircle /></div>
                <p>Your ID and certifications have been successfully verified.</p>
            </div>
        </div>
    </div>
);

export default MechanicProfilePage;