// src/components/ServiceCompletion/RatingModal.js
import React, { useState } from 'react';
import Modal from '../UI/Modal';
import Button from '../UI/Button';
import { Star } from 'lucide-react';
import './RatingModal.scss';

const LABELS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

const RatingModal = ({ isOpen, onClose, onSubmit, mechanicName }) => {
    const [rating, setRating] = useState(0);
    const [hover, setHover] = useState(0);
    const [comment, setComment] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const handleSubmit = async () => {
        if (!rating) return;
        setSubmitting(true);
        try {
            await onSubmit?.(rating, comment.trim());
        } finally {
            setSubmitting(false);
        }
    };

    const active = hover || rating;

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={mechanicName ? `Rate your service with ${mechanicName}` : 'Rate your service'}
        >
            <div className="rating-modal">
                <p>How was your experience? Your feedback helps other drivers choose.</p>
                <div className="star-rating-input" role="radiogroup" aria-label="Rating">
                    {[1, 2, 3, 4, 5].map((value) => (
                        <label key={value} aria-label={`${value} star${value > 1 ? 's' : ''}`}>
                            <input type="radio" name="rating" value={value} checked={rating === value} onChange={() => setRating(value)} />
                            <Star
                                className="star"
                                size={40}
                                onMouseEnter={() => setHover(value)}
                                onMouseLeave={() => setHover(0)}
                                color={value <= active ? 'var(--safety, #f2b705)' : 'var(--border-medium)'}
                                fill={value <= active ? 'var(--safety, #f2b705)' : 'transparent'}
                            />
                        </label>
                    ))}
                </div>
                <p className="rating-label" aria-live="polite">{LABELS[active] || '\u00a0'}</p>
                <textarea
                    placeholder="Leave a detailed review (optional)..."
                    rows="4"
                    maxLength={500}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                />
                <Button fullWidth size="large" onClick={handleSubmit} disabled={rating === 0} loading={submitting}>
                    Submit review
                </Button>
            </div>
        </Modal>
    );
};

export default RatingModal;
