// src/components/Mechanic/TrackingDetailsCard.js

import React from 'react';
import { Phone, MessageSquare, XCircle } from 'lucide-react';
import StarRating from '../UI/StarRating';
import Button from '../UI/Button';
import './TrackingDetailsCard.scss';

const TrackingDetailsCard = ({ mechanic, onOpenChat, onCancel }) => {
  if (!mechanic) {
    // Show a placeholder or loading state if mechanic data isn't ready
    return (
      <div className="tracking-details-card">
        <div className="card-header">
          <h4>Searching for a mechanic...</h4>
        </div>
      </div>
    );
  }

  return (
    <div className="tracking-details-card">
      <div className="card-header">
        <h4>Mechanic on the way!</h4>
      </div>
      <div className="card-body">
        <div className="mechanic-info">
          <div className="avatar">{mechanic.name.charAt(0)}</div>
          <div className="details">
            <span className="name">{mechanic.name}</span>
            <StarRating rating={mechanic.rating} />
          </div>
        </div>
        <div className="vehicle-info">
          <span>Vehicle</span>
          <span className="value">{mechanic.vehicle}</span>
        </div>
      </div>
      <div className="card-actions">
        <Button variant="secondary" onClick={onOpenChat}>
          <MessageSquare size={18} /> Chat
        </Button>
        <Button variant="secondary">
          <Phone size={18} /> Call
        </Button>
        <Button variant="danger" onClick={onCancel}>
          <XCircle size={18} /> Cancel
        </Button>
      </div>
    </div>
  );
};

export default TrackingDetailsCard;