// src/pages/mechanic/MechanicJobsPage.js

import React, { useState, useEffect } from 'react';

import { motion } from 'framer-motion';
import { List, Map, MapPin, Wrench } from 'lucide-react';
import Button from '../../components/UI/Button';
import JobOfferModal from '../../components/Mechanic/JobOfferModal';
import { useToast } from '../../contexts/ToastContext';
import { mechanicService } from '../../services/mechanicService';
import LoadingSpinner from '../../components/UI/LoadingSpinner';
import './MechanicJobsPage.scss';

const MechanicJobsPage = () => {
    const [viewMode, setViewMode] = useState('list');
    const [jobs, setJobs] = useState([]);
    const [loading, setLoading] = useState(true);
    const { showToast } = useToast();

    // --- NEW STATE FOR THE MODAL ---
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedJob, setSelectedJob] = useState(null);

    useEffect(() => {
        const fetchJobs = async () => {
            try {
                setLoading(true);
                const data = await mechanicService.getAvailableJobs();
                // Transform data if needed to match UI expectations
                // Backend returns: { _id, issue, vehicleType, location, distance, customerOffer, createdAt }
                // UI expects: { id, issue, location, offer, distance, type }
                const formattedJobs = data.jobs.map(job => ({
                    id: job._id,
                    issue: job.issue,
                    location: job.location,
                    offer: job.customerOffer,
                    distance: job.distance,
                    type: job.vehicleType
                }));
                setJobs(formattedJobs);
            } catch (error) {
                console.error("Error fetching available jobs:", error);
                showToast("Failed to load available jobs", "error");
            } finally {
                setLoading(false);
            }
        };

        fetchJobs();
    }, [showToast]);

    // --- NEW HANDLERS FOR JOB ACTIONS ---
    const handleJobClick = (job) => {
        setSelectedJob(job);
        setIsModalOpen(true);
    };

    const handleAcceptJob = async (jobId) => {
        try {
            const job = jobs.find(j => j.id === jobId);
            if (!job) return;

            await mechanicService.bidJob(jobId, job.offer);

            // A bid doesn't assign the job: the customer picks from all offers.
            // It shows up under "New requests" on the dashboard once they choose you.
            showToast(`Offer sent for job #${jobId.slice(-6)} at the customer's price. You'll be notified if they pick you.`, 'success');
            setJobs(prevJobs => prevJobs.filter(j => j.id !== jobId));
            setIsModalOpen(false);
        } catch (error) {
            console.error("Accept job error:", error);
            showToast(error.message || "Failed to accept job", 'error');
        }
    };

    const handleCounterOffer = async (jobId, offer) => {
        try {
            await mechanicService.bidJob(jobId, offer);
            showToast(`Counter-offer of PKR ${offer} sent for job #${jobId.slice(-6)}!`, 'info');
            setJobs(prevJobs => prevJobs.filter(j => j.id !== jobId)); // Remove job from list
            setIsModalOpen(false);
        } catch (error) {
            console.error("Counter offer error:", error);
            showToast(error.message || "Failed to send counter offer", 'error');
        }
    };

    if (loading) return <LoadingSpinner />;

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
