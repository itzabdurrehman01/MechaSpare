// src/components/Mechanic/MechanicProfileModal.js
import React from 'react';
import Modal from '../UI/Modal';
import StarRating from '../UI/StarRating';
import Button from '../UI/Button';
import './MechanicProfileModal.scss';

// Mock data for a single mechanic's profile
const mockMechanic = {
    name: "Ali Hassan",
    specialties: ["Engine Diagnostics", "Toyota & Honda", "Tire Repair"],
    rating: 4.8,
    reviewsCount: 124,
    memberSince: 2022,
    reviews: [
        { name: "Sarah A.", text: "Ali was amazing! He arrived quickly and fixed my car's battery issue in minutes. Very professional." },
        { name: "Bilal K.", text: "Honest and reliable. Didn't try to upsell me on anything. Highly recommended." },
    ]
}

const MechanicProfileModal = ({ isOpen, onClose }) => {
    const mechanic = mockMechanic; // Use mock data for now

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Mechanic Profile">
            <div className="mechanic-profile">
                <div className="profile-header">
                    <h3>{mechanic.name}</h3>
                    <div className="rating-summary">
                        <StarRating rating={mechanic.rating} />
                        <span>{mechanic.rating} ({mechanic.reviewsCount} reviews)</span>
                    </div>
                </div>
                <div className="profile-body">
                    <h4>Specialties</h4>
                    <div className="specialties-tags">
                        {mechanic.specialties.map(spec => <span key={spec} className="tag">{spec}</span>)}
                    </div>

                    <h4>Recent Reviews</h4>
                    <div className="reviews-list">
                        {mechanic.reviews.map((review, index) => (
                            <div key={index} className="review-item">
                                <p>"{review.text}"</p>
                                <span>- {review.name}</span>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="profile-footer">
                    <Button onClick={onClose} fullWidth>Request This Mechanic</Button>
                </div>
            </div>
        </Modal>
    );
};

export default MechanicProfileModal;