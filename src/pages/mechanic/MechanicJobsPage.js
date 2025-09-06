// src/pages/mechanic/MechanicJobsPage.js

import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom'; // <-- IMPORT useNavigate
import { motion } from 'framer-motion';
import { List, Map, MapPin, Wrench } from 'lucide-react';
import Button from '../../components/UI/Button';
import JobOfferModal from '../../components/Mechanic/JobOfferModal'; // <-- IMPORT THE MODAL
import { useToast } from '../../contexts/ToastContext'; // <-- Import toast for feedback
import './MechanicJobsPage.scss';

// Mock data for the page
const initialMockJobs = [
    { id: 1, issue: 'Flat Tire', location: 'Gulberg, Lahore', offer: 1200, distance: 2.5, type: 'Car' },
    { id: 2, issue: 'Battery Dead', location: 'F-11, Islamabad', offer: 1500, distance: 4.1, type: 'Bike' },
    { id: 3, issue: 'Engine Overheating', location: 'Clifton, Karachi', offer: 2500, distance: 5.8, type: 'Car' },
    { id: 4, issue: 'Brake Noise', location: 'Saddar, Rawalpindi', offer: 1000, distance: 1.5, type: 'Car' },
    { id: 5, issue: 'Towing Service', location: 'Blue Area, Islamabad', offer: 3000, distance: 6.2, type: 'Van' },
];

const MechanicJobsPage = () => {
    const [viewMode, setViewMode] = useState('list');
    const [jobs, setJobs] = useState(initialMockJobs);
    const { showToast } = useToast();
    const navigate = useNavigate(); // <-- Initialize navigate

    // --- NEW STATE FOR THE MODAL ---
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedJob, setSelectedJob] = useState(null);

    // --- NEW HANDLERS FOR JOB ACTIONS ---
    const handleJobClick = (job) => {
        setSelectedJob(job);
        setIsModalOpen(true);
    };

    const handleAcceptJob = (jobId) => {
        showToast(`Job #${jobId} accepted! Navigating to job details...`, 'success');
        setJobs(prevJobs => prevJobs.filter(j => j.id !== jobId)); // Remove job from list

        // Navigate to mission control / job details page
        navigate(`/mechanic/job/${jobId}`);
    };

    const handleCounterOffer = (jobId, offer) => {
        showToast(`Counter-offer of PKR ${offer} sent for job #${jobId}!`, 'info');
        setJobs(prevJobs => prevJobs.filter(j => j.id !== jobId)); // Remove job from list
    };

    return (
        <div className="mechanic-jobs-page">
            <div className="page-controls">
                <div className="filters">
                    <input type="text" placeholder="Search by location..." />
                    <select><option>Filter by issue type</option></select>
                    <select><option>Sort by distance</option></select>
                </div>
                <div className="view-toggle">
                    <button className={viewMode === 'list' ? 'active' : ''} onClick={() => setViewMode('list')}><List /> List</button>
                    <button className={viewMode === 'map' ? 'active' : ''} onClick={() => setViewMode('map')}><Map /> Map</button>
                </div>
            </div>

            {viewMode === 'list' && (
                <div className="job-list-container">
                    {jobs.length > 0 ? jobs.map((job, index) => (
                        <motion.div 
                            key={job.id} 
                            className="job-list-item"
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: index * 0.05 }}
                            onClick={() => handleJobClick(job)} // <-- Open modal on click
                        >
                            <div className="job-info">
                                <h3><Wrench size={18} /> {job.issue}</h3>
                                <p><MapPin size={16} /> {job.location} ({job.distance} km away)</p>
                            </div>
                            <div className="job-offer">
                                <span>Customer Offer</span>
                                <strong>PKR {job.offer.toLocaleString()}</strong>
                            </div>
                            {/* The action buttons are now in the modal */}
                        </motion.div>
                    )) : (
                        <div className="no-jobs-found">
                            <p>There are no jobs matching your current filters.</p>
                        </div>
                    )}
                </div>
            )}

            {viewMode === 'map' && (
                <div className="map-view-container">
                    <p>Map view of available jobs would be displayed here.</p>
                </div>
            )}

            {/* --- RENDER THE MODAL --- */}
            <JobOfferModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                job={selectedJob}
                onAccept={handleAcceptJob}
                onCounter={handleCounterOffer}
            />
        </div>
    );
};

export default MechanicJobsPage;
