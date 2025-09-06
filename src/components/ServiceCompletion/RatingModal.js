// src/components/ServiceCompletion/RatingModal.js
import React, { useState } from 'react';
import Modal from '../UI/Modal';
import Button from '../UI/Button';
import { Star } from 'lucide-react';
import './RatingModal.scss';

const RatingModal = ({ isOpen, onClose, mechanicName }) => {
    const [rating, setRating] = useState(0);
    const [hover, setHover] = useState(0);

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={`Rate Your Service with ${mechanicName}`}>
            <div className="rating-modal">
                <p>How was your experience? Your feedback helps us improve.</p>
                <div className="star-rating-input">
                    {[...Array(5)].map((star, index) => {
                        const ratingValue = index + 1;
                        return (
                            <label key={index}>
                                <input type="radio" name="rating" value={ratingValue} onClick={() => setRating(ratingValue)} />
                                <Star 
                                    className="star" 
                                    size={40} 
                                    onMouseEnter={() => setHover(ratingValue)}
                                    onMouseLeave={() => setHover(0)}
                                    color={ratingValue <= (hover || rating) ? "#ffc107" : "#e4e5e9"}
                                    fill={ratingValue <= (hover || rating) ? "#ffc107" : "#e4e5e9"}
                                />
                            </label>
                        );
                    })}
                </div>
                <textarea placeholder="Leave a detailed review (optional)..." rows="4"></textarea>
                <Button fullWidth size="large" onClick={onClose} disabled={rating === 0}>Submit Review</Button>
            </div>
        </Modal>
    );
};

export default RatingModal;