// src/pages/TrackingPage.js

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import InteractiveMap from '../components/Map/InteractiveMap';
import TrackingDetailsCard from '../components/Mechanic/TrackingDetailsCard';
import StatusProgressBar from '../components/ServiceCompletion/StatusProgressBar';
import ChatWindow from '../components/Chat/ChatWindow';
import PaymentModal from '../components/ServiceCompletion/PaymentModal';
import RatingModal from '../components/ServiceCompletion/RatingModal';
import { useToast } from '../contexts/ToastContext';
import './TrackingPage.scss';

const mockStatuses = ['Assigned', 'En Route', 'Arrived', 'Completed'];

const TrackingPage = () => {
  const { serviceId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [isRatingOpen, setIsRatingOpen] = useState(false);
  const [mockStatusIndex, setMockStatusIndex] = useState(0);

  // 🔄 Simulate mechanic status updates
  useEffect(() => {
    const progressInterval = setInterval(() => {
      setMockStatusIndex((prevIndex) => {
        const nextIndex = prevIndex + 1;
        if (nextIndex < mockStatuses.length) {
          showToast(`Status Updated: ${mockStatuses[nextIndex]}`, 'info');
          return nextIndex;
        }
        clearInterval(progressInterval);
        setIsPaymentOpen(true);
        return prevIndex;
      });
    }, 8000);

    return () => clearInterval(progressInterval);
  }, [showToast]);

  const handleCancel = () => {
    if (window.confirm('Are you sure you want to cancel this service request?')) {
      showToast('Service request cancelled.', 'info');
      navigate('/history');
    }
  };

  const handlePaymentSuccess = () => {
    setIsPaymentOpen(false);
    showToast('Payment Successful!', 'success');
    setTimeout(() => setIsRatingOpen(true), 500);
  };

  const handleRatingSubmit = () => {
    setIsRatingOpen(false);
    showToast('Thank you for your feedback!', 'success');
    navigate('/history');
  };

  // Current status
  const currentStatus = mockStatuses[mockStatusIndex];

  // 🛠 Mock mechanic progress (moving closer each update)
  const mockServiceData = {
    status: currentStatus,
    eta: Math.max(16 - mockStatusIndex * 5, 2),
    mechanic: {
      id: 1,
      name: 'Ali Hassan',
      rating: 4.8,
      vehicle: 'Honda CD70',
      location: {
        lat: 33.6944 + mockStatusIndex * 0.01,
        lng: 73.0519 + mockStatusIndex * 0.01,
      },
    },
  };

  // 👤 Fixed user location
  const userLocation = { lat: 33.7379, lng: 73.0844 };

  return (
    <div className="tracking-page">
      {/* Header */}
      <div className="page-header">
        <h2>Tracking Your Service Request</h2>
      </div>

      {/* Status banner */}
      <div className="status-banner">
        <h3>
          Status: <strong>{mockServiceData.status}</strong>
        </h3>
        <p>
          Estimated Arrival: <strong>{mockServiceData.eta} minutes</strong>
        </p>
      </div>

      {/* Progress bar */}
      <StatusProgressBar currentStatus={mockServiceData.status} />

      {/* Map + Details */}
      <div className="tracking-layout">
        <div className="map-area">
          <InteractiveMap
            userLocation={userLocation}
            mechanics={[mockServiceData.mechanic]}
          />
        </div>
        <div className="details-area">
          <TrackingDetailsCard
            mechanic={mockServiceData.mechanic}
            onOpenChat={() => setIsChatOpen(true)}
            onCancel={handleCancel}
          />
        </div>
      </div>

      {/* Chat Window */}
      {isChatOpen && (
        <ChatWindow mechanicName={mockServiceData.mechanic.name} />
      )}

      {/* Payment Modal */}
      <PaymentModal
        isOpen={isPaymentOpen}
        onClose={handlePaymentSuccess}
        serviceCost="2500"
      />

      {/* Rating Modal */}
      <RatingModal
        isOpen={isRatingOpen}
        onClose={handleRatingSubmit}
        mechanicName={mockServiceData.mechanic.name}
      />
    </div>
  );
};

export default TrackingPage;
