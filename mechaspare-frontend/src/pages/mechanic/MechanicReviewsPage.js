// src/pages/mechanic/MechanicReviewsPage.js
import React, { useState, useEffect } from 'react';
import StarRating from '../../components/UI/StarRating';
import { mechanicService } from '../../services/mechanicService';
import LoadingSpinner from '../../components/UI/LoadingSpinner';
import { useToast } from '../../contexts/ToastContext';

const MechanicReviewsPage = () => {
    const [reviews, setReviews] = useState([]);
    const [stats, setStats] = useState({ totalReviews: 0, averageRating: 0 });
    const [loading, setLoading] = useState(true);
    const { showToast } = useToast();

    useEffect(() => {
        const fetchReviews = async () => {
            try {
                const data = await mechanicService.getReviews();
                setReviews(data.reviews || []);
                setStats(data.stats || { totalReviews: 0, averageRating: 0 });
            } catch (error) {
                console.error("Error fetching reviews:", error);
                showToast("Failed to load reviews", "error");
            } finally {
                setLoading(false);
            }
        };

        fetchReviews();
    }, [showToast]);

    if (loading) return <LoadingSpinner />;

    return (
        <div>
            <div className="dashboard-stats">
                <div className="stat-card">
                    <h4>Overall Rating</h4>
                    <p>{stats.averageRating} ★</p>
                </div>
                <div className="stat-card">
                    <h4>Total Reviews</h4>
                    <p>{stats.totalReviews}</p>
                </div>
            </div>
            <div className="widget">
                <h3>All Customer Reviews</h3>
                <div className="review-list">
                    {reviews.length === 0 ? (
                        <p>No reviews yet.</p>
                    ) : (
                        reviews.map((review) => (
                            <div className="review-item" key={review._id}>
                                <div className="review-header">
                                    <strong>{review.customerName}</strong>
                                    <StarRating rating={review.rating} />
                                </div>
                                <p>"{review.comment}"</p>
                                <small style={{ color: '#888', display: 'block', marginTop: '5px' }}>
                                    {new Date(review.date).toLocaleDateString()}
                                </small>
                            </div>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
};

export default MechanicReviewsPage;