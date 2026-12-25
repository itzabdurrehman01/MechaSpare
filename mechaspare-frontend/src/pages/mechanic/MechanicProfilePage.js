import React, { useState, useEffect } from 'react';
import Button from '../../components/UI/Button';
import InputField from '../../components/UI/InputField';
import { CheckCircle, AlertCircle } from 'lucide-react';
import { mechanicService } from '../../services/mechanicService';
import { useToast } from '../../contexts/ToastContext';
import LoadingSpinner from '../../components/UI/LoadingSpinner';
import SpecialtyPicker from '../../components/Mechanic/SpecialtyPicker';
import PortfolioManager from '../../components/Mechanic/PortfolioManager';
import './MechanicFormPages.scss';

const MechanicProfilePage = () => {
    const { showToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [updating, setUpdating] = useState(false);
    const [profile, setProfile] = useState({
        name: '',
        licenseNumber: '',
        specialties: [],
        portfolio: [],
        experience: 0,
        hourlyRate: 0,
        minPrice: 0,
        verificationStatus: 'pending'
    });

    useEffect(() => {
        const fetchProfile = async () => {
            try {
                const data = await mechanicService.getProfile();
                setProfile({
                    name: data.user?.name || '',
                    // New mechanics get a placeholder licence until they enter their own.
                    licenseNumber: data.licenseNumber?.startsWith('PENDING-') ? '' : (data.licenseNumber || ''),
                    specialties: data.specialties || [],
                    portfolio: data.portfolio || [],
                    experience: data.experience || 0,
                    hourlyRate: data.hourlyRate || 0,
                    minPrice: data.minPrice || 0,
                    verificationStatus: data.verificationStatus || 'pending'
                });
            } catch (error) {
                console.error("Error fetching profile:", error);
                showToast("Failed to load profile", "error");
            } finally {
                setLoading(false);
            }
        };

        fetchProfile();
    }, [showToast]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!profile.specialties.length) { showToast('Choose at least one thing you do', 'error'); return; }
        setUpdating(true);
        try {
            // Prepare update data
            const updateData = {
                specialties: profile.specialties,
                experience: Number(profile.experience),
                hourlyRate: Number(profile.hourlyRate),
                minPrice: Number(profile.minPrice)
            };
            await mechanicService.updateProfile(updateData);
            showToast("Profile updated successfully", "success");
        } catch (error) {
            console.error("Error updating profile:", error);
            showToast(error.message || "Failed to update profile", "error");
        } finally {
            setUpdating(false);
        }
    };

    if (loading) return <LoadingSpinner />;

    return (
        <div className="mechanic-form-page">
            <div className="form-grid">
                <div className="widget">
                    <h3>Public Profile Information</h3>
                    <form onSubmit={handleSubmit}>
                        <InputField 
                            label="Your Name" 
                            value={profile.name}
                            disabled
                        />
                        <InputField 
                            label="License Number" 
                            value={profile.licenseNumber}
                            helperText="Checked by our team. Contact support to change it."
                            disabled
                        />
                        <SpecialtyPicker legend="What do you do?" value={profile.specialties} onChange={(specialties) => setProfile({...profile, specialties})} />
                        <InputField 
                            label="Experience (Years)" 
                            type="number"
                            value={profile.experience}
                            onChange={(e) => setProfile({...profile, experience: e.target.value})}
                        />
                         <InputField 
                            label="Hourly Rate (PKR)" 
                            type="number"
                            value={profile.hourlyRate}
                            onChange={(e) => setProfile({...profile, hourlyRate: e.target.value})}
                        />
                        <InputField 
                            label="Minimum Visit Price (PKR)" 
                            type="number"
                            value={profile.minPrice}
                            onChange={(e) => setProfile({...profile, minPrice: e.target.value})}
                        />
                        <div style={{ marginTop: '20px' }}>
                            <Button type="submit" variant="primary" isLoading={updating}>
                                Update Profile
                            </Button>
                        </div>
                    </form>
                </div>
                
                <div className="widget">
                    <h3>Photos of your work</h3>
                    <PortfolioManager initial={profile.portfolio} />
                </div>

                <div className="widget">
                    <h3>Account Status</h3>
                    <div className="status-indicator">
                        {profile.verificationStatus === 'approved' ? (
                            <div style={{ display: 'flex', alignItems: 'center', color: 'green', gap: '10px' }}>
                                <CheckCircle size={24} />
                                <div>
                                    <strong>Verified Mechanic</strong>
                                    <p>Your profile is verified. You can accept jobs.</p>
                                </div>
                            </div>
                        ) : (
                            <div style={{ display: 'flex', alignItems: 'center', color: 'orange', gap: '10px' }}>
                                <AlertCircle size={24} />
                                <div>
                                    <strong>Verification Pending</strong>
                                    <p>Your documents are under review.</p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default MechanicProfilePage;