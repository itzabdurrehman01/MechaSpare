// src/pages/mechanic/MechanicReviewsPage.js
import React, { useState, useEffect } from 'react';
import StarRating from '../../components/UI/StarRating';
import { mechanicService } from '../../services/mechanicService';
import LoadingSpinner from '../../components/UI/LoadingSpinner';
import { useT } from '../../i18n';
import { useToast } from '../../contexts/ToastContext';
import './MechanicFormPages.scss';

const MechanicReviewsPage = () => {
    const [reviews, setReviews] = useState([]);
    const [stats, setStats] = useState({ totalReviews: 0, averageRating: 0 });
    const [loading, setLoading] = useState(true);
    const { showToast } = useToast();
    const t = useT();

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
        <div className="mechanic-form-page">
            <div className="dashboard-stats">
                <div className="stat-card">
                    <h4>{t('Your rating')}</h4>
                    <p>{stats.averageRating} ★</p>
                </div>
                <div className="stat-card">
                    <h4>{t('Reviews')}</h4>
                    <p>{stats.totalReviews}</p>
                </div>
            </div>
            <div className="widget">
                <h3>{t('What customers said')}</h3>
                <div className="review-list">
                    {reviews.length === 0 ? (
                        <p className="no-data">{t('No reviews yet. Customers can rate you after each job.')}</p>
                    ) : (
                        reviews.map((review) => (
                            <div className="review-item" key={review._id}>
                                <div className="review-header">
                                    <strong>{review.customerName}</strong>
                                    <StarRating rating={review.rating} />
                                </div>
                                {review.comment && <p>"{review.comment}"</p>}
                                {review.tags?.length > 0 && <p>{review.tags.map((x) => t(x)).join(`${t(',')} `)}</p>}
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