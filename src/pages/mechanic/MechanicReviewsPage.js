// src/pages/mechanic/MechanicReviewsPage.js
import React from 'react';
import StarRating from '../../components/UI/StarRating';

const MechanicReviewsPage = () => (
    <div>
        <div className="dashboard-stats">
            <div className="stat-card"><h4>Overall Rating</h4><p>4.9 ★</p></div>
            <div className="stat-card"><h4>Total Reviews</h4><p>152</p></div>
        </div>
        <div className="widget">
            <h3>All Customer Reviews</h3>
            <div className="review-list">
                 <div className="review-item">
                    <div className="review-header">
                        <strong>Aisha K.</strong><StarRating rating={5} />
                    </div>
                    <p>"Zain was incredibly fast and professional. Highly recommended!"</p>
                </div>
                 <div className="review-item">
                    <div className="review-header">
                        <strong>Bilal Khan</strong><StarRating rating={4} />
                    </div>
                    <p>"Good service, very helpful."</p>
                </div>
            </div>
        </div>
    </div>
);

export default MechanicReviewsPage;