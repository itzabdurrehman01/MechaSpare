// src/components/ServiceRequest/MechanicListItem.js

import React from 'react';
import { motion } from 'framer-motion';
import { Star, Clock } from 'lucide-react';
import Button from '../UI/Button';
import './MechanicListItem.scss';

const MechanicListItem = ({ mechanic, onSelect, onViewProfile, isSelected }) => {
  const itemVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: { opacity: 1, y: 0 },
  };

  const isAccepted = mechanic.status === 'accepted';

  return (
    <motion.div 
      className={`mechanic-card ${isSelected ? 'selected' : ''}`} 
      variants={itemVariants}
    >
      <div className="card-header">
        <div className="mechanic-info">
          <h4>{mechanic.name}</h4>
          <div className="mechanic-rating">
            <Star size={16} className="icon icon-rating" />
            <strong>{typeof mechanic.rating === 'object' ? mechanic.rating.average : mechanic.rating}</strong>
            <span className="eta">({mechanic.eta} min away)</span>
          </div>
        </div>
        
        {/* --- DYNAMIC OFFER SECTION --- */}
        <div className={`mechanic-offer ${isAccepted ? 'accepted' : 'counter'}`}>
          <span>{isAccepted ? 'Accepted Your Offer' : 'Counter-Offer'}</span>
          <strong>PKR {mechanic.finalPrice}</strong>
        </div>
      </div>

      <div className="card-footer">
        <Button variant="outline" size="small" onClick={(e) => { e.stopPropagation(); onViewProfile(mechanic); }}>
          View Profile
        </Button>
        <Button 
          variant={isSelected ? 'success' : 'primary'} 
          size="small" 
          onClick={() => onSelect(mechanic)}
        >
          {isSelected ? 'Selected' : 'Accept & Book'}
        </Button>
      </div>
    </motion.div>
  );
};

export default MechanicListItem;