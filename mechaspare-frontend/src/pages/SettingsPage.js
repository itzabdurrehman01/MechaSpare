// src/pages/ProfilePage.js
import React, { useState } from 'react';
import useAuth from '../hooks/useAuth';
import Button from '../components/UI/Button';
import InputField from '../components/UI/InputField';
import { User, Lock, Car, Wrench, FileText } from 'lucide-react';
import { Bell, Sun, Moon } from 'lucide-react'; // <-- Import new icons
import './SettingsPage.scss';

const SettingsPage = () => {
    const { user } = useAuth();
    const [activeTab, setActiveTab] = useState('profile');
    const [theme, setTheme] = useState('light');

    const renderContent = () => {
        switch (activeTab) {
            case 'profile':
                return (
                    <div className="tab-content">
                        <h3>Profile Information</h3>
                        <form>
                            <InputField label="Full Name" name="name" defaultValue={user.name} />
                            <InputField label="Email" name="email" type="email" defaultValue={user.email} disabled />
                            <Button variant="primary">Save Changes</Button>
                        </form>
                    </div>
                );
            case 'vehicles':
                return (
                    <div className="tab-content">
                        <h3>My Vehicles</h3>
                        <p>This feature is coming soon! You'll be able to save your vehicle details for faster service requests.</p>
                    </div>
                );
            case 'security':
                return (
                     <div className="tab-content">
                        <h3>Change Password</h3>
                        <form>
                            <InputField label="Current Password" name="currentPassword" type="password" />
                            <InputField label="New Password" name="newPassword" type="password" />
                            <InputField label="Confirm New Password" name="confirmPassword" type="password" />
                            <Button variant="primary">Update Password</Button>
                        </form>
                    </div>
                );
            default:
                return null;
        }
    };

    return (
        <div className="settings-page"> {/* Renamed class */}
            <div className="page-header"><h2>Account Settings</h2></div>
            <div className="profile-layout">
                <aside className="profile-sidebar">
                    {/* ... */}
                    <button className={activeTab === 'notifications' ? 'active' : ''} onClick={() => setActiveTab('notifications')}>
                        <Bell size={18} /> Notifications
                    </button>
                    <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
                        {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />} Theme
                    </button>
                </aside>
                <main className="profile-content">
                    {renderContent()}
                </main>
            </div>
        </div>
    );
};

export default SettingsPage;