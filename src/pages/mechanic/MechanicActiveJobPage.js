// src/pages/mechanic/MechanicActiveJobPage.js

import React, { useState } from 'react';
import { useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MapPin, User, Wrench, Phone, MessageSquare, Car, ShieldCheck, DollarSign, Star } from 'lucide-react';
import Button from '../../components/UI/Button';
import InteractiveMap from '../../components/Map/InteractiveMap';
import ChatWindow from '../../components/Chat/ChatWindow';
import { useToast } from '../../contexts/ToastContext';
import './MechanicActiveJobPage.scss';

// Mock data for a single active job
const mockActiveJob = {
    id: 99,
    customer: { name: 'Aisha Khan', rating: 4.9, location: { lat: 33.7379, lng: 73.0844 } },
    vehicle: { make: 'Honda', model: 'Civic', year: 2020, color: 'White' },
    issue: 'Brake Noise',
    details: 'There is a loud squealing noise every time I press the brakes, especially at low speed.',
    status: 'En Route',
    initialOffer: 1500,
};

const MechanicActiveJobPage = () => {
    const { jobId } = useParams();
    const [job, setJob] = useState(mockActiveJob);
    const [isChatOpen, setIsChatOpen] = useState(false);
    const { showToast } = useToast();

    // Cost management
    const [partsCost, setPartsCost] = useState(0);

    const handleStatusUpdate = (newStatus) => {
        setJob(prev => ({ ...prev, status: newStatus }));
        showToast(`Status updated to: ${newStatus}`, 'info');
    };

    const totalBill = job.initialOffer + Number(partsCost || 0);

    return (
        <div className="mechanic-active-job-page">
            <div className="job-details-panel">
                <div className="panel-header">
                    <h3>Active Job Details</h3>
                    <span className="job-id">ID: #{jobId}</span>
                </div>

                <div className="panel-section customer-details">
                    <h4><User size={18} /> Customer Information</h4>
                    <p><strong>Name:</strong> {job.customer.name}</p>
                    <p>
                        <Star size={14} className="star-icon" /> {job.customer.rating} / 5
                    </p>
                    <div className="customer-actions">
                        <Button variant="outline" size="small" onClick={() => setIsChatOpen(!isChatOpen)}>
                            <MessageSquare size={16}/> {isChatOpen ? 'Close Chat' : 'Open Chat'}
                        </Button>
                        <Button variant="outline" size="small"><Phone size={16}/> Call</Button>
                    </div>
                </div>

                <div className="panel-section vehicle-details">
                    <h4><Car size={18} /> Vehicle Details</h4>
                    <p><strong>Vehicle:</strong> {job.vehicle.make} {job.vehicle.model} ({job.vehicle.year})</p>
                    <p><strong>Color:</strong> {job.vehicle.color}</p>
                    <p><strong>Problem:</strong> {job.issue}</p>
                </div>

                <div className="panel-section issue-details">
                    <h4><Wrench size={18} /> Reported Issue Details</h4>
                    <p>"{job.details}"</p>
                </div>

                <div className="panel-section cost-updater">
                    <h4><DollarSign size={18} /> Final Bill</h4>
                    <div className="cost-item">
                        <span>Agreed Price:</span>
                        <strong>PKR {job.initialOffer.toLocaleString()}</strong>
                    </div>
                    <div className="cost-item">
                        <span>Parts Cost:</span>
                        <input 
                            type="number" 
                            placeholder="e.g., 500" 
                            value={partsCost} 
                            onChange={(e) => setPartsCost(e.target.value)} 
                        />
                    </div>
                    <div className="cost-total">
                        <span>Total Bill:</span>
                        <strong>PKR {totalBill.toLocaleString()}</strong>
                    </div>
                </div>
                
                <div className="panel-section status-updater">
                    <h4><ShieldCheck size={18} /> Update Job Status</h4>
                    <div className="status-buttons">
                        <Button variant="secondary" onClick={() => handleStatusUpdate('Arrived')}>Arrived</Button>
                        <Button variant="primary" onClick={() => handleStatusUpdate('Completed')}>Service Completed</Button>
                    </div>
                </div>
            </div>

            <div className="job-map-panel">
                <InteractiveMap userLocation={job.customer.location} />
                {isChatOpen && (
                    <motion.div 
                        className="chat-container-floating"
                        initial={{ y: "100%" }}
                        animate={{ y: 0 }}
                    >
                        <ChatWindow mechanicName={job.customer.name} />
                    </motion.div>
                )}
            </div>
        </div>
    );
};

export default MechanicActiveJobPage;
