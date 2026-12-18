// src/pages/mechanic/MechanicActiveJobPage.js

import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MapPin, User, Wrench, Phone, MessageSquare, Car, ShieldCheck, DollarSign, Star } from 'lucide-react';
import Button from '../../components/UI/Button';
import InteractiveMap from '../../components/Map/InteractiveMap';
import ChatWindow from '../../components/Chat/ChatWindow';
import { useToast } from '../../contexts/ToastContext';
import { mechanicService } from '../../services/mechanicService';
import LoadingSpinner from '../../components/UI/LoadingSpinner';
import './MechanicActiveJobPage.scss';

const MechanicActiveJobPage = () => {
    const { jobId } = useParams();
    const [job, setJob] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);
    const [isChatOpen, setIsChatOpen] = useState(false);
    const { showToast } = useToast();
    const [mechanicLocation, setMechanicLocation] = useState(null);

    // Cost management
    const [partsCost, setPartsCost] = useState(0);

    // Get mechanic location
    useEffect(() => {
        if (navigator.geolocation) {
            const watchId = navigator.geolocation.watchPosition(
                (position) => {
                    setMechanicLocation({
                        lat: position.coords.latitude,
                        lng: position.coords.longitude
                    });
                },
                (error) => console.error("Error getting location", error),
                { enableHighAccuracy: true }
            );
            return () => navigator.geolocation.clearWatch(watchId);
        }
    }, []);

    useEffect(() => {
        const fetchJobDetails = async () => {
            try {
                setIsLoading(true);
                const data = await mechanicService.getServiceStatus(jobId);
                // Adjust for data structure: getServiceStatus returns { serviceRequest: ... } usually
                // But mechanicService.getServiceStatus wrapper might return data directly?
                // Let's check mechanicService.js wrapper. 
                // It does: return response.data.serviceRequest;
                // So 'data' is the job object.
                setJob(data);
                if (data.pricing?.mechanicPrice && data.pricing?.mechanicPrice > data.pricing?.customerOffer) {
                    setPartsCost(data.pricing.mechanicPrice - data.pricing.customerOffer);
                }
            } catch (err) {
                console.error("Error fetching job details:", err);
                setError("Failed to load job details.");
                showToast("Failed to load job details.", "error");
            } finally {
                setIsLoading(false);
            }
        };

        if (jobId) {
            fetchJobDetails();
        }
    }, [jobId, showToast]);

    const handleStatusUpdate = async (newStatus) => {
        try {
            const updatedJob = await mechanicService.updateJobStatus(jobId, newStatus);
            setJob(updatedJob);
            showToast(`Status updated to: ${newStatus.replace(/_/g, ' ')}`, 'success');
        } catch (err) {
            showToast(err.message || "Failed to update status.", "error");
        }
    };

    const handleCompleteJob = async () => {
        try {
             // If there are parts costs, we might want to update the final price before completing
             // Agreed price (bid / counter-offer) plus any parts used on the job
             const finalTotal = (job.pricing?.finalPrice ?? job.pricing?.customerOffer ?? 0) + Number(partsCost || 0);
             const updatedJob = await mechanicService.updateJobStatus(jobId, 'completed', { finalPrice: finalTotal });
             setJob(updatedJob);
             showToast("Job marked as completed!", "success");
        } catch (err) {
            showToast(err.message || "Failed to complete job.", "error");
        }
    };

    if (isLoading) return <LoadingSpinner />;
    if (error) return <div className="error-message">{error}</div>;
    if (!job) return <div className="error-message">Job not found</div>;

    const currentPrice = job.pricing?.finalPrice || job.pricing?.customerOffer || 0;
    const totalBill = (job.pricing?.finalPrice ?? job.pricing?.customerOffer ?? 0) + Number(partsCost || 0);

    return (
        <div className="mechanic-active-job-page">
            <div className="job-details-panel">
                <div className="panel-header">
                    <h3>Active Job Details</h3>
                    <span className="job-id">ID: #{jobId.slice(-6)}</span>
                    <span className={`status-badge ${job.status}`}>{job.status.replace('_', ' ')}</span>
                </div>

                <div className="panel-section customer-details">
                    <h4><User size={18} /> Customer Information</h4>
                    <p><strong>Name:</strong> {job.customer?.name || 'Unknown'}</p>
                    <p><strong>Phone:</strong> {job.customer?.phone || 'N/A'}</p>
                    <div className="customer-actions">
                        <Button variant="outline" size="small" onClick={() => setIsChatOpen(!isChatOpen)}>
                            <MessageSquare size={16}/> {isChatOpen ? 'Close Chat' : 'Open Chat'}
                        </Button>
                        <a href={`tel:${job.customer?.phone}`} className="btn-outline-small">
                            <Button variant="outline" size="small"><Phone size={16}/> Call</Button>
                        </a>
                    </div>
                </div>

                <div className="panel-section vehicle-details">
                    <h4><Car size={18} /> Vehicle Details</h4>
                    <p><strong>Vehicle:</strong> {job.vehicle?.make} {job.vehicle?.model} ({job.vehicle?.year})</p>
                    <p><strong>Color:</strong> {job.vehicle?.color || 'N/A'}</p>
                    <p><strong>Plate:</strong> {job.vehicle?.plateNumber || 'N/A'}</p>
                </div>

                <div className="panel-section issue-details">
                    <h4><Wrench size={18} /> Reported Issue</h4>
                    <p><strong>Issue:</strong> {job.issue}</p>
                    {job.details && <p><strong>Details:</strong> "{job.details}"</p>}
                </div>

                <div className="panel-section cost-updater">
                    <h4><DollarSign size={18} /> Final Bill</h4>
                    <div className="cost-item">
                        <span>Base Price:</span>
                        <strong>PKR {(job.pricing?.customerOffer || 0).toLocaleString()}</strong>
                    </div>
                    {job.status !== 'completed' && job.status !== 'cancelled' ? (
                        <div className="cost-item">
                            <span>Additional Costs (Parts/Labor):</span>
                            <input 
                                type="number" 
                                placeholder="0" 
                                value={partsCost} 
                                onChange={(e) => setPartsCost(e.target.value)}
                                min="0"
                            />
                        </div>
                    ) : (
                         <div className="cost-item">
                            <span>Additional Costs:</span>
                            <strong>PKR {(job.pricing?.finalPrice - job.pricing?.customerOffer || 0).toLocaleString()}</strong>
                        </div>
                    )}
                    <div className="cost-total">
                        <span>Total Bill:</span>
                        <strong>PKR {job.status === 'completed' ? (job.pricing?.finalPrice || 0).toLocaleString() : totalBill.toLocaleString()}</strong>
                    </div>
                </div>
                
                {job.status !== 'completed' && job.status !== 'cancelled' && (
                    <div className="panel-section status-updater">
                        <h4><ShieldCheck size={18} /> Update Job Status</h4>
                        <div className="status-buttons">
                            {job.status === 'assigned' && (
                                <Button variant="secondary" onClick={() => handleStatusUpdate('on_the_way')}>On The Way</Button>
                            )}
                            {job.status === 'on_the_way' && (
                                <Button variant="secondary" onClick={() => handleStatusUpdate('arrived')}>Arrived</Button>
                            )}
                            {job.status === 'arrived' && (
                                <Button variant="secondary" onClick={() => handleStatusUpdate('in_progress')}>Start Job</Button>
                            )}
                            {job.status === 'in_progress' && (
                                <Button variant="primary" onClick={handleCompleteJob}>Complete Job</Button>
                            )}
                        </div>
                    </div>
                )}
            </div>
            
            {/* Map and Chat Section */}
            <div className="job-map-panel">
                 {job.location && (
                    <InteractiveMap 
                        userLocation={mechanicLocation}
                        targetLocation={job.location.coordinates ? { lat: job.location.coordinates[0], lng: job.location.coordinates[1] } : null}
                        zoom={14}
                    />
                 )}
                 {isChatOpen && (
                    <div className="floating-chat">
                        <ChatWindow customerName={job.customer?.name} currentUserRole="mechanic" />
                    </div>
                 )}
            </div>
        </div>
    );
};

export default MechanicActiveJobPage;
