// src/components/Mechanic/JobOfferModal.js

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import Modal from '../UI/Modal';
import Button from '../UI/Button';
import InputField from '../UI/InputField';
import { MapPin, Wrench, DollarSign, User } from 'lucide-react';
import './JobOfferModal.scss';

const JobOfferModal = ({ job, isOpen, onClose, onAccept, onCounter }) => {
  const [isCountering, setIsCountering] = useState(false);
  const [counterOffer, setCounterOffer] = useState('');

  if (!job) return null;

  const handleCounterSubmit = () => {
    // In a real app, you'd add validation here
    onCounter(job._id, counterOffer);
    onClose();
  };

  const handleAccept = () => {
    onAccept(job._id);
    onClose();
  };

  const offerAmount = job.pricing?.customerOffer || job.offer || 0;
  const address = job.location?.address || job.location || "Location not provided";
  const distance = job.distance ? `(${job.distance} km away)` : "";

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="New Service Request">
      <div className="job-offer-modal">
        <div className="job-details">
          <div className="detail-item"><Wrench size={18}/> <strong>Issue:</strong> {job.issue}</div>
          <div className="detail-item"><MapPin size={18}/> <strong>Location:</strong> {address} {distance}</div>
          <div className="detail-item"><User size={18}/> <strong>Customer Rating:</strong> 4.8 ★</div>
        </div>

        <div className="offer-summary">
          <p>Customer's Offer</p>
          <h2>PKR {offerAmount.toLocaleString()}</h2>
        </div>
        
        {!isCountering ? (
          <motion.div 
            className="action-buttons"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
          >
            <Button variant="success" size="large" onClick={handleAccept}>Accept Offer</Button>
            <Button variant="outline" size="large" onClick={() => setIsCountering(true)}>Make Counter-Offer</Button>
            <Button variant="secondary" size="large" onClick={onClose}>Ignore</Button>
          </motion.div>
        ) : (
          <motion.div 
            className="counter-offer-form"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <h4>Your Counter-Offer</h4>
            <InputField 
              name="counterOffer"
              type="number"
              placeholder="e.g., 1500"
              value={counterOffer}
              onChange={(e) => setCounterOffer(e.target.value)}
            />
            <div className="action-buttons">
              <Button variant="secondary" onClick={() => setIsCountering(false)}>Cancel</Button>
              <Button variant="primary" onClick={handleCounterSubmit}>Send Counter</Button>
            </div>
          </motion.div>
        )}
      </div>
    </Modal>
  );
};

export default JobOfferModal;