// src/components/Mechanic/MechanicProfileModal.js
import React from 'react';
import { MapPin, Clock, Phone, Wrench } from 'lucide-react';
import Modal from '../UI/Modal';
import StarRating from '../UI/StarRating';
import Button from '../UI/Button';
import './MechanicProfileModal.scss';

// Shows the mechanic picked on the request map, using the data from their bid / search result.
const MechanicProfileModal = ({ isOpen, onClose, mechanic }) => {
    if (!mechanic) return null;

    const rating = Number(mechanic.rating) || 0;
    const ratingCount = mechanic.ratingCount;
    const specialties = mechanic.specialties || [];
    const price = Number(mechanic.finalPrice);

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Mechanic profile">
            <div className="mechanic-profile">
                <div className="profile-header">
                    <h3>{mechanic.name}</h3>
                    <div className="rating-summary">
                        {rating > 0 ? (
                            <>
                                <StarRating rating={rating} />
                                <span>{rating.toFixed(1)}{ratingCount ? ` (${ratingCount} reviews)` : ''}</span>
                            </>
                        ) : (
                            <span>New on MechaSpare — no reviews yet</span>
                        )}
                    </div>
                </div>

                <div className="profile-body">
                    <ul className="profile-facts">
                        {mechanic.distance !== undefined && (
                            <li><MapPin size={16} /> {mechanic.distance} km away</li>
                        )}
                        {mechanic.eta !== undefined && (
                            <li><Clock size={16} /> About {mechanic.eta} min to reach you</li>
                        )}
                        {mechanic.experience !== undefined && (
                            <li><Wrench size={16} /> {mechanic.experience} years of experience</li>
                        )}
                        {mechanic.phone && (
                            <li><Phone size={16} /> <a href={`tel:${mechanic.phone}`}>{mechanic.phone}</a></li>
                        )}
                    </ul>

                    {Number.isFinite(price) && price > 0 && (
                        <div className="profile-price">
                            <span>{mechanic.status === 'counter-offer' ? 'Counter-offer' : 'Accepts your offer'}</span>
                            <strong>PKR {price.toLocaleString()}</strong>
                        </div>
                    )}

                    {specialties.length > 0 && (
                        <>
                            <h4>Specialties</h4>
                            <div className="specialties-tags">
                                {specialties.map(spec => <span key={spec} className="tag">{spec}</span>)}
                            </div>
                        </>
                    )}
                </div>
                <div className="profile-footer">
                    <Button onClick={onClose} fullWidth variant="outline">Close</Button>
                </div>
            </div>
        </Modal>
    );
};

export default MechanicProfileModal;
