// src/pages/mechanic/MechanicDashboardPage.js

import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import useAuth from '../../hooks/useAuth';
import { motion } from 'framer-motion';
import { DollarSign, Wrench, Star, CheckCircle, MapPin, Target } from 'lucide-react';
import Button from '../../components/UI/Button';
import JobOfferModal from '../../components/Mechanic/JobOfferModal';
import { useToast } from '../../contexts/ToastContext';
import { mechanicService } from '../../services/mechanicService';
import LoadingSpinner from '../../components/UI/LoadingSpinner';
import './MechanicDashboardPage.scss';

const MechanicDashboardPage = () => {
    const { user } = useAuth();
    const { showToast } = useToast();
    const navigate = useNavigate();
    const [isAvailable, setIsAvailable] = useState(true);
    const [verificationStatus, setVerificationStatus] = useState(null);
    
    const [assignedJobs, setAssignedJobs] = useState([]);
    const [activeJob, setActiveJob] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedJob, setSelectedJob] = useState(null);

    const [stats, setStats] = useState({
        todayEarnings: 0,
        todayJobs: 0,
        rating: 0,
        completedJobs: 0
    });

    const todayGoal = 5000;
    const progress = Math.min((stats.todayEarnings / todayGoal) * 100, 100);

    useEffect(() => {
        const fetchData = async () => {
            try {
                setIsLoading(true);
                
                // Fetch stats
                const statsData = await mechanicService.getEarnings();
                setStats(prev => ({
                    ...prev,
                    todayEarnings: statsData.todayEarnings || 0,
                    todayJobs: statsData.todayJobs || 0,
                    rating: statsData.rating?.average || 0,
                    completedJobs: statsData.completedJobs || 0
                }));

                // Availability and approval state come from the profile
                try {
                    const profile = await mechanicService.getProfile();
                    const mech = profile?.mechanic || profile;
                    if (mech?.availability) setIsAvailable(mech.availability.isAvailable !== false);
                    if (mech?.verificationStatus) setVerificationStatus(mech.verificationStatus);
                } catch (e) { /* profile is optional for the dashboard */ }

                // Fetch assigned jobs (New Requests)
                const assignedData = await mechanicService.getMechanicJobs('assigned');
                setAssignedJobs(assignedData.jobs || []);

                // Fetch active jobs (On the way, Arrived, In Progress)
                const accepted = await mechanicService.getMechanicJobs('accepted');
                const onTheWay = await mechanicService.getMechanicJobs('on_the_way');
                const arrived = await mechanicService.getMechanicJobs('arrived');
                const inProgress = await mechanicService.getMechanicJobs('in_progress');
                
                const active = [
                    ...(accepted.jobs || []),
                    ...(onTheWay.jobs || []), 
                    ...(arrived.jobs || []), 
                    ...(inProgress.jobs || [])
                ].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))[0]; // Get most recent active

                setActiveJob(active || null);

            } catch (error) {
                console.error("Error fetching dashboard data:", error);
                showToast("Failed to load dashboard data", "error");
            } finally {
                setIsLoading(false);
            }
        };

        fetchData();
    }, [showToast]);

    const handleJobClick = (job) => {
        setSelectedJob(job);
        setIsModalOpen(true);
    };

    const handleAcceptJob = async (jobId) => {
        // The customer booked this mechanic; accepting confirms the job at the agreed price.
        try {
            await mechanicService.acceptJob(jobId);
            setIsModalOpen(false);
            showToast('Job accepted. Head to the customer when ready.', 'success');
            navigate(`/mechanic/job/${jobId}`);
        } catch (error) {
            showToast(error.message, 'error');
        }
    };

    const handleAvailabilityToggle = async () => {
        const next = !isAvailable;
        setIsAvailable(next); // optimistic
        try {
            await mechanicService.updateAvailability(next);
            showToast(next ? 'You are now available for jobs' : 'You are offline', 'info');
        } catch (error) {
            setIsAvailable(!next);
            showToast(error.message, 'error');
        }
    };

    const handleCounterOffer = async (jobId, offer) => {
        try {
            await mechanicService.counterOfferJob(jobId, offer);
            showToast(`Counter offer of PKR ${offer} sent!`, 'success');
            setIsModalOpen(false);
            // Refresh jobs
            // fetchData(); // Ideally we should refactor fetchData to be callable here, or just update local state
            setAssignedJobs(prev => prev.map(job => 
                job._id === jobId 
                ? { ...job, pricing: { ...job.pricing, mechanicPrice: offer } } 
                : job
            ));
        } catch (error) {
            console.error("Counter offer error:", error);
            showToast(error.message || "Failed to send counter offer", 'error');
        }
    };

    if (isLoading) return <LoadingSpinner />;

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
                            onChange={handleAvailabilityToggle} 
                        />
                        <span className="slider"></span>
                    </label>
                    <span>{isAvailable ? 'Available for Jobs' : 'Offline'}</span>
                </div>
            </div>

            {verificationStatus && verificationStatus !== 'approved' && (
                <div className={`verification-banner verification-banner--${verificationStatus}`} role="status">
                    {verificationStatus === 'pending'
                        ? 'Your profile is waiting for admin approval. Customers will see you and you can bid on jobs once it is approved.'
                        : 'Your profile was not approved. Update your details in Profile or contact support.'}
                </div>
            )}

            {/* --- KPI STATS CARDS --- */}
            <div className="dashboard-stats">
                <div className="stat-card">
                    <div className="icon-wrapper"><DollarSign /></div>
                    <div className="stat-info"><h4>Today's Earnings</h4><p>PKR {stats.todayEarnings.toLocaleString()}</p></div>
                </div>
                <div className="stat-card">
                    <div className="icon-wrapper"><Wrench /></div>
                    <div className="stat-info"><h4>Jobs Today</h4><p>{stats.todayJobs}</p></div>
                </div>
                <div className="stat-card">
                    <div className="icon-wrapper"><Star /></div>
                    <div className="stat-info"><h4>Rating</h4><p>{stats.rating.toFixed(1)}</p></div>
                </div>
                <div className="stat-card">
                    <div className="icon-wrapper"><CheckCircle /></div>
                    <div className="stat-info"><h4>All-time Jobs</h4><p>{stats.completedJobs}</p></div>
                </div>
            </div>

            <div className="dashboard-content-grid">
                
                {/* --- LEFT COLUMN: JOB LIST --- */}
                <div className="jobs-column">
                    <div className="section-header">
                        <h3>New Job Requests</h3>
                        <Link to="/mechanic/jobs" className="view-all">View All</Link>
                    </div>

                    <div className="job-list">
                        {assignedJobs.length === 0 ? (
                            <p className="no-data">No new job requests at the moment.</p>
                        ) : (
                            assignedJobs.map(job => (
                                <motion.div 
                                    key={job._id} 
                                    className="job-card"
                                    whileHover={{ scale: 1.02 }}
                                    onClick={() => handleJobClick(job)}
                                >
                                    <div className="job-card-header">
                                        <span className="issue-badge">{job.issue}</span>
                                        <span className="price-tag">PKR {job.pricing?.customerOffer}</span>
                                    </div>
                                    <div className="job-card-body">
                                        <p className="location"><MapPin size={14}/> {job.customer?.location?.address || "Location shared"}</p>
                                        <p className="distance"><Target size={14}/> {job.distance || "N/A"} km away</p>
                                    </div>
                                    <Button size="small" variant="primary" onClick={(e) => {
                                        e.stopPropagation();
                                        handleAcceptJob(job._id);
                                    }}>View Details</Button>
                                </motion.div>
                            ))
                        )}
                    </div>
                </div>

                {/* --- RIGHT COLUMN: ACTIVE JOB & GOALS --- */}
                <div className="sidebar-column">
                    
                    {/* ACTIVE JOB WIDGET */}
                    <div className="active-job-widget">
                        <h3>Current Active Job</h3>
                        {activeJob ? (
                            <div className="active-job-card">
                                <div className="active-job-header">
                                    <div className="customer-info">
                                        <h4>{activeJob.customer?.name}</h4>
                                        <span className="status">{activeJob.status.replace('_', ' ')}</span>
                                    </div>
                                    <div className="job-actions">
                                        <Button size="small" onClick={() => navigate(`/mechanic/job/${activeJob._id}`)}>Resume</Button>
                                    </div>
                                </div>
                                <div className="active-job-details">
                                    <p><strong>Vehicle:</strong> {activeJob.vehicle?.make} {activeJob.vehicle?.model}</p>
                                    <p><strong>Issue:</strong> {activeJob.issue}</p>
                                </div>
                            </div>
                        ) : (
                            <div className="no-active-job">
                                <p>You have no active jobs right now.</p>
                            </div>
                        )}
                    </div>

                    {/* EARNINGS GOAL WIDGET */}
                    <div className="earnings-goal-widget">
                        <h3>Daily Goal</h3>
                        <div className="goal-progress">
                            <div className="progress-bar">
                                <div className="progress-fill" style={{ width: `${progress}%` }}></div>
                            </div>
                            <div className="goal-labels">
                                <span>PKR {Number(stats.todayEarnings).toLocaleString()} earned</span>
                                <span>Goal PKR {Number(todayGoal).toLocaleString()}</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* JOB OFFER MODAL */}
            <JobOfferModal 
                isOpen={isModalOpen} 
                onClose={() => setIsModalOpen(false)} 
                job={selectedJob}
                onAccept={() => handleAcceptJob(selectedJob._id)}
                onCounter={handleCounterOffer}
            />
        </div>
    );
};

export default MechanicDashboardPage;
