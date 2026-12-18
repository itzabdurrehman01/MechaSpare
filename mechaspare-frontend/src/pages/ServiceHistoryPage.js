// src/pages/ServiceHistoryPage.js

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { mechanicService } from '../services/mechanicService';
import SkeletonLoader from '../components/UI/SkeletonLoader';
import Button from '../components/UI/Button';
import { formatDate } from '../utils/helpers'; // A helper for clean dates
import './ServiceHistoryPage.scss';
import { Wrench } from 'lucide-react';

const ServiceHistoryPage = () => {
    const [history, setHistory] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const loadHistory = async () => {
            try {
                // Fetch data from our service
                const data = await mechanicService.getServiceHistory();
                setHistory(data);
            } catch (err) {
                console.error("Failed to fetch service history:", err);
                setError("We couldn't load your service history. Please try again later.");
            } finally {
                // Ensure loading is turned off whether it succeeds or fails
                setIsLoading(false);
            }
        };

        loadHistory();
    }, []); // Empty dependency array means this runs once on mount

    // Renders the status badge with a color corresponding to the status
    const renderStatusBadge = (status) => {
        const statusClass = `status-${status.toLowerCase()}`;
        return <span className={`status-badge ${statusClass}`}>{status}</span>;
    };

    // Main render logic starts here
    const renderContent = () => {
        if (isLoading) {
            // Show a skeleton loader for a professional loading state
            return <SkeletonLoader type="row" count={3} />;
        }

        if (error) {
            // Show a clear error message if the API call fails
            return <div className="error-state">{error}</div>;
        }

        if (history.length === 0) {
            return (
                <div className="empty-state">
                    <Wrench size={80} className="empty-icon" />
                    <h3>No Service History</h3>
                    <p>You haven't requested any services yet. When you do, they will appear here.</p>
                    <Link to="/request-service"><Button size="large">Request a Service</Button></Link>
                </div>
            );
        }

        // If all checks pass, render the history table
        return (
            <div className="history-table-container">
                <table className="history-table">
                    <thead>
                        <tr>
                            <th>Date</th>
                            <th>Service</th>
                            <th>Mechanic</th>
                            <th>Cost</th>
                            <th>Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        {history.map(item => (
                            <tr key={item.id}>
                                <td>{formatDate(item.date)}</td>
                                <td>{item.service}</td>
                                <td>{item.mechanicName || 'N/A'}</td>
                                <td>{item.cost}</td>
                                <td>{renderStatusBadge(item.status)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        );
    };

    return (
        <div className="service-history-page">
            <div className="page-header">
                <h2>Service History</h2>
                <p>A record of all your past service requests with MechaLink.</p>
            </div>
            {renderContent()}
        </div>
    );
};

export default ServiceHistoryPage;