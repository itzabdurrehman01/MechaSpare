// src/pages/mechanic/MechanicDashboardPage.js

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom'; // ✅ Added useNavigate
import useAuth from '../../hooks/useAuth';
import { motion } from 'framer-motion';
import { DollarSign, Wrench, Star, CheckCircle, MapPin, Target } from 'lucide-react';
import Button from '../../components/UI/Button';
import JobOfferModal from '../../components/Mechanic/JobOfferModal';
import { useToast } from '../../contexts/ToastContext';
import './MechanicDashboardPage.scss';

// --- MOCK DATA ---
const initialMockJobs = [
    { id: 1, issue: 'Flat Tire', location: 'Gulberg, Lahore', distance: 2.5, offer: 1200 },
    { id: 2, issue: 'Battery Dead', location: 'F-11, Islamabad', distance: 4.1, offer: 1500 },
    { id: 3, issue: 'Engine Overheating', location: 'Clifton, Karachi', distance: 5.8, offer: 2500 },
];

const mockActiveJob = {
    id: 99,
    customer: 'Aisha Khan',
    issue: 'Brake Noise',
    status: 'En Route',
};

const mockWeeklyEarnings = [
    { day: 'Mon', earnings: 3500 },
    { day: 'Tue', earnings: 5200 },
    { day: 'Wed', earnings: 4100 },
    { day: 'Thu', earnings: 6800 },
    { day: 'Fri', earnings: 7200 },
    { day: 'Sat', earnings: 9500 },
    { day: 'Sun', earnings: 8100 },
];

const MechanicDashboardPage = () => {
    const { user } = useAuth();
    const { showToast } = useToast();
    const navigate = useNavigate(); // ✅ Initialize navigate
    const [isAvailable, setIsAvailable] = useState(true);
    const [jobs, setJobs] = useState(initialMockJobs);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedJob, setSelectedJob] = useState(null);

    const todayEarnings = 4500;
    const todayGoal = 5000;
    const progress = Math.min((todayEarnings / todayGoal) * 100, 100);
    const maxEarning = Math.max(...mockWeeklyEarnings.map(d => d.earnings));

    // --- NEW HANDLERS FOR JOB ACTIONS ---
    const handleJobClick = (job) => {
        setSelectedJob(job);
        setIsModalOpen(true);
    };

    const handleAcceptJob = (jobId) => {
        showToast(`Job #${jobId} accepted! Navigating to job details...`, 'success');
        setJobs(prevJobs => prevJobs.filter(j => j.id !== jobId));

        // ✅ Redirect mechanic to job details
        navigate(`/mechanic/job/${jobId}`);
    };

    const handleCounterOffer = (jobId, offer) => {
        showToast(`Counter-offer of PKR ${offer} sent for job #${jobId}!`, 'info');
        setJobs(prevJobs => prevJobs.filter(j => j.id !== jobId));
    };

    return (
        <div className="mechanic-dashboard-page">
            <div className="dashboard-header">
                <h2>Welcome back, {user?.name?.split(' ')[0]}!</h2>
                <p>Here's a snapshot of your business today.</p>
            </div>
            
            {/* --- TOP BAR WITH AVAILABILITY --- */}
            <div className="dashboard-topbar">
                <div className="availability-toggle">
                    <label>
                        <input 
                            type="checkbox" 
                            checked={isAvailable} 
                            onChange={() => setIsAvailable(!isAvailable)} 
                        />
                        <span className="slider"></span>
                    </label>
                    <span>{isAvailable ? 'Available for Jobs' : 'Offline'}</span>
                </div>
            </div>

            {/* --- KPI STATS CARDS --- */}
            <div className="dashboard-stats">
                <div className="stat-card">
                    <div className="icon-wrapper"><DollarSign /></div>
                    <div className="stat-info"><h4>Today's Earnings</h4><p>PKR {todayEarnings.toLocaleString()}</p></div>
                </div>
                <div className="stat-card">
                    <div className="icon-wrapper"><Wrench /></div>
                    <div className="stat-info"><h4>Jobs Today</h4><p>3</p></div>
                </div>
                <div className="stat-card">
                    <div className="icon-wrapper"><Star /></div>
                    <div className="stat-info"><h4>Your Rating</h4><p>4.9 ★</p></div>
                </div>
                 <div className="stat-card">
                    <div className="icon-wrapper"><CheckCircle /></div>
                    <div className="stat-info"><h4>Acceptance Rate</h4><p>92%</p></div>
                </div>
            </div>

            {/* --- DAILY GOAL PROGRESS --- */}
            <div className="daily-goal widget">
                <h3><Target size={18}/> Daily Goal</h3>
                <p>Goal: PKR {todayGoal.toLocaleString()}</p>
                <div className="goal-progress-bar">
                    <div 
                        className="goal-progress-fill" 
                        style={{ width: `${progress}%` }}
                    ></div>
                </div>
                <p className="goal-status">
                    {todayEarnings >= todayGoal 
                        ? "🎉 Goal Achieved!" 
                        : `You’re at ${progress.toFixed(0)}% of your goal.`}
                </p>
            </div>

            {/* --- MAIN DASHBOARD GRID --- */}
            <div className="dashboard-grid">
                <div className="main-column">
                    <div className="widget job-feed">
                        <h3>Live Job Feed</h3>
                        <div className="job-list">
                            {jobs.map(job => (
                                <motion.div 
                                    key={job.id} 
                                    className="job-card" 
                                    whileHover={{ scale: 1.02, zIndex: 2 }}
                                    onClick={() => handleJobClick(job)}
                                >
                                    <div className="job-card-map-placeholder"></div>
                                    <div className="job-card-details">
                                        <h4>{job.issue}</h4>
                                        <p><MapPin size={14} /> {job.location} ({job.distance} km away)</p>
                                        <div className="job-offer">
                                            <span>Customer Offer</span>
                                            <strong>PKR {job.offer.toLocaleString()}</strong>
                                        </div>
                                    </div>
                                </motion.div>
                            ))}
                             {jobs.length === 0 && <p className="no-jobs">No new jobs in your area right now.</p>}
                        </div>
                    </div>
                </div>

                <div className="side-column">
                    <div className="widget active-job">
                        <h3>Active Job</h3>
                        <p><strong>Customer:</strong> {mockActiveJob.customer}</p>
                        <p><strong>Issue:</strong> {mockActiveJob.issue}</p>
                        <p><strong>Status:</strong> <span className="status-badge">{mockActiveJob.status}</span></p>
                        <Link to={`/mechanic/job/${mockActiveJob.id}`}>
                            <Button fullWidth>View Details</Button>
                        </Link>
                    </div>

                    <div className="widget performance-summary">
                        <h3>Weekly Earnings</h3>
                        <div className="chart-container">
                            {mockWeeklyEarnings.map(day => (
                                <div key={day.day} className="chart-bar-wrapper">
                                    <div 
                                        className="chart-bar" 
                                        style={{ height: `${(day.earnings / maxEarning) * 100}%` }}
                                        title={`PKR ${day.earnings.toLocaleString()}`}
                                    ></div>
                                    <span className="chart-label">{day.day}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>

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

export default MechanicDashboardPage;
