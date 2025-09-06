// src/components/ServiceRequest/SideRequestPanel.js

import React, { useState } from 'react';
import { motion } from 'framer-motion';
import DatePicker from 'react-datepicker';
import { User, MapPin, Wrench, AlertCircle, Tag, Calendar, Clock } from 'lucide-react';
import { VEHICLE_TYPES, COMMON_ISSUES } from '../../utils/constants';
import Button from '../UI/Button';
import MechanicListItem from './MechanicListItem';
import SkeletonLoader from '../UI/SkeletonLoader';
import LocationAutocomplete from './LocationAutocomplete';
import './SideRequestPanel.scss';

const SideRequestPanel = ({
  step,
  onStepChange,
  formData,
  setFormData,
  onFormSubmit,
  nearbyMechanics,
  onSelectMechanic,
  onViewProfile,
  selectedMechanic,
  onConfirmRequest,
  isLoading,
  onLocationSelect,
}) => {
  const [requestFor, setRequestFor] = useState('me');
  const [bookingType, setBookingType] = useState('now'); // 'now' or 'later'

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleOfferChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleDateChange = (date) => {
    setFormData((prev) => ({ ...prev, scheduleDate: date }));
  };

  // NEW: Handle details submit to optionally skip bidding step
  const handleDetailsSubmit = () => {
    if (formData.issue === 'Towing Service') {
      onFormSubmit(); // directly trigger the search (step 3)
    } else {
      onStepChange(2); // normal flow — go to "Make an Offer"
    }
  };

  const renderContent = () => {
    switch (step) {
      case 0:
        return (
          <motion.div key="step0" className="flow-step">
            <h3>Who needs assistance?</h3>
            <div className="request-for-options">
              <button
                className={`option-btn ${requestFor === 'me' ? 'active' : ''}`}
                onClick={() => setRequestFor('me')}
              >
                <User /> For Me
              </button>
              <button
                className={`option-btn ${requestFor === 'other' ? 'active' : ''}`}
                onClick={() => setRequestFor('other')}
              >
                <MapPin /> Someone Else
              </button>
            </div>
            {requestFor === 'other' && (
              <motion.div
                className="address-search"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <p>Enter their location</p>
                <LocationAutocomplete onLocationSelect={onLocationSelect} />
              </motion.div>
            )}
            {requestFor === 'me' && (
              <div className="current-location-prompt">
                <p>We will use your device's current location.</p>
                <Button
                  onClick={() => onStepChange(1, 'current')}
                  fullWidth
                  size="large"
                >
                  Continue
                </Button>
              </div>
            )}
          </motion.div>
        );

      case 1:
        return (
          <motion.div key="step1" className="flow-step">
            <div className="step-header">
              <Button variant="secondary" onClick={() => onStepChange(0)} size="small">
                Back
              </Button>
              <h3>Request Details</h3>
            </div>

            <div className="booking-type-toggle">
              <button
                className={bookingType === 'now' ? 'active' : ''}
                onClick={() => setBookingType('now')}
              >
                <Clock size={18} /> Now
              </button>
              <button
                className={bookingType === 'later' ? 'active' : ''}
                onClick={() => setBookingType('later')}
              >
                <Calendar size={18} /> Schedule
              </button>
            </div>

            {bookingType === 'later' && (
              <motion.div
                className="date-picker-wrapper"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              >
                <DatePicker
                  selected={formData.scheduleDate || null}
                  onChange={handleDateChange}
                  showTimeSelect
                  dateFormat="MMMM d, yyyy h:mm aa"
                  minDate={new Date()}
                  className="custom-datepicker"
                  placeholderText="Click to select date and time"
                />
              </motion.div>
            )}

            <div className="input-group">
              <Wrench />
              <select
                name="issue"
                value={formData.issue}
                onChange={handleInputChange}
              >
                <option value="">What's the issue?</option>
                {COMMON_ISSUES.map((i) => (
                  <option key={i} value={i}>
                    {i}
                  </option>
                ))}
              </select>
            </div>
            <div className="input-group">
              <AlertCircle />
              <select
                name="vehicle"
                value={formData.vehicle}
                onChange={handleInputChange}
              >
                <option value="">Which vehicle?</option>
                {VEHICLE_TYPES.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="input-group details-group">
              <textarea
                name="details"
                placeholder="Add details (e.g., car model...)"
                value={formData.details}
                onChange={handleInputChange}
                rows="3"
              />
            </div>

            <Button
              onClick={handleDetailsSubmit}
              fullWidth
              size="large"
              disabled={
                !formData.vehicle ||
                !formData.issue ||
                (bookingType === 'later' && !formData.scheduleDate)
              }
            >
              {formData.issue === 'Towing Service'
                ? 'Find Towing Trucks'
                : 'Next: Make an Offer'}
            </Button>
          </motion.div>
        );

      case 2:
        return (
          <motion.div key="step2" className="flow-step">
            <div className="step-header">
              <Button variant="secondary" onClick={() => onStepChange(1)} size="small">
                Back
              </Button>
              <h3>Make Your Offer</h3>
            </div>
            <p className="step-subtitle">
              Suggest a price you're willing to pay. The recommended fair price is around{' '}
              <strong>PKR 1200-1500</strong>.
            </p>
            <div className="input-group offer-input">
              <Tag />
              <span>PKR</span>
              <input
                type="text"
                name="offer"
                placeholder="1200"
                value={formData.offer || ''}
                onChange={handleOfferChange}
              />
            </div>
            <Button
              onClick={onFormSubmit}
              fullWidth
              size="large"
              disabled={!formData.offer || formData.offer < 100}
            >
              Find Mechanics
            </Button>
          </motion.div>
        );

      case 3:
        return (
          <motion.div key="step3" className="flow-step">
            <div className="step-header">
              <h3>Mechanics are Responding</h3>
              {isLoading && <span className="loader">Searching...</span>}
            </div>
            <div className="bidding-summary">
              Your Offer: <strong>PKR {formData.offer}</strong>
            </div>
            <motion.div
              className="mechanic-list"
              variants={{
                visible: { transition: { staggerChildren: 0.1 } },
              }}
              initial="hidden"
              animate="visible"
            >
              {isLoading ? (
                <SkeletonLoader type="card" count={3} />
              ) : nearbyMechanics.length > 0 ? (
                nearbyMechanics.map((mech) => (
                  <MechanicListItem
                    key={mech.id}
                    mechanic={mech}
                    onSelect={onSelectMechanic}
                    onViewProfile={onViewProfile}
                    isSelected={selectedMechanic?.id === mech.id}
                  />
                ))
              ) : (
                <p className="no-mechanics-found">
                  No mechanics found. Please go back and try a different price.
                </p>
              )}
            </motion.div>
            <div className="button-group">
              <Button variant="secondary" onClick={() => onStepChange(2)}>
                Change Offer
              </Button>
              <Button onClick={onConfirmRequest} disabled={!selectedMechanic}>
                Book {selectedMechanic?.name.split(' ')[0] || 'Mechanic'}
              </Button>
            </div>
          </motion.div>
        );

      default:
        return null;
    }
  };

  return <div className="side-request-panel">{renderContent()}</div>;
};

export default SideRequestPanel;
