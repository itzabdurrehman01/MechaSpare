// src/pages/TrackingPage.js

import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import InteractiveMap from '../components/Map/InteractiveMap';
import TrackingDetailsCard from '../components/Mechanic/TrackingDetailsCard';
import StatusProgressBar from '../components/ServiceCompletion/StatusProgressBar';
import ChatWindow from '../components/Chat/ChatWindow';
import PaymentModal from '../components/ServiceCompletion/PaymentModal';
import RatingModal from '../components/ServiceCompletion/RatingModal';
import Button from '../components/UI/Button';
import { useToast } from '../contexts/ToastContext';
import { mechanicService } from '../services/mechanicService';
import LoadingSpinner from '../components/UI/LoadingSpinner';
import './TrackingPage.scss';

const TrackingPage = () => {
  const { serviceId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [serviceRequest, setServiceRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [isRatingOpen, setIsRatingOpen] = useState(false);

  // Poll for status updates
  useEffect(() => {
    let intervalId;

    const fetchStatus = async () => {
      try {
        const data = await mechanicService.getServiceStatus(serviceId);
        setServiceRequest(prev => {
           // Check for status change to show toast
           if (prev && prev.status !== data.status) {
             showToast(`Status updated: ${data.status.replace(/_/g, ' ')}`, 'info');
           }
           // Ask for payment when the job finishes (or on arrival at an unpaid finished job),
           // then for a rating once it's paid.
           const unpaid = data.status === 'completed' && data.payment?.status !== 'paid';
           const unrated = data.status === 'completed' && data.payment?.status === 'paid' && !data.rating?.customerRating;
           const justLoaded = !prev;
           if (unpaid && (justLoaded || prev.status !== 'completed')) {
             setIsPaymentOpen(true);
           }
           if (unrated && justLoaded) {
             setIsRatingOpen(true);
           }
           return data;
        });
        setLoading(false);
      } catch (error) {
        console.error("Error fetching service status:", error);
        // Don't show toast on every poll error to avoid spam
      }
    };

    fetchStatus();
    intervalId = setInterval(fetchStatus, 5000); // Poll every 5 seconds

    return () => clearInterval(intervalId);
  }, [serviceId, showToast]);

  const handleCancel = async () => {
    if (window.confirm('Are you sure you want to cancel this service request?')) {
      try {
        await mechanicService.cancelService(serviceId, "User cancelled");
        showToast('Service request cancelled.', 'info');
        navigate('/history');
      } catch (error) {
        showToast('Failed to cancel request.', 'error');
      }
    }
  };

  const handlePaymentSuccess = (payment) => {
    setIsPaymentOpen(false);
    setServiceRequest((prev) => (prev ? { ...prev, payment: { ...prev.payment, ...payment, status: 'paid' } } : prev));
    showToast('Payment Successful!', 'success');
    setTimeout(() => setIsRatingOpen(true), 500);
  };

  const handleRatingSubmit = async (rating, comment) => {
    try {
      await mechanicService.rateService(serviceId, rating, comment);
      setIsRatingOpen(false);
      showToast('Thank you for your feedback!', 'success');
      navigate('/history');
    } catch (error) {
      showToast('Failed to submit rating.', 'error');
    }
  };

  const handleAcceptOffer = async () => {
    try {
      await mechanicService.acceptMechanicOffer(serviceId);
      showToast('Offer accepted!', 'success');
      // Refresh status immediately
      const updated = await mechanicService.getServiceStatus(serviceId);
      setServiceRequest(updated);
    } catch (error) {
      showToast('Failed to accept offer.', 'error');
    }
  };

  if (loading && !serviceRequest) return <LoadingSpinner />;
  if (!serviceRequest) return <div className="error-message">Service request not found.</div>;

  const { status, mechanic, estimatedArrival, duration } = serviceRequest;
  const mechanicName = mechanic?.user?.name || "Searching for mechanic...";
  const mechanicPhone = mechanic?.user?.phone;
  
  // Only show an ETA when the server has one
  const eta = estimatedArrival ? Math.max(0, Math.ceil((new Date(estimatedArrival) - new Date()) / 60000)) : null;
  const awaitingPayment = status === 'completed' && serviceRequest.payment?.status !== 'paid';

  return (
    <div className="tracking-page">
      {/* Header */}
      <div className="page-header">
        <h2>Tracking Your Service Request</h2>
        <span className="service-id">ID: #{serviceId.slice(-6)}</span>
      </div>

      {/* Status banner */}
      <div className="status-banner">
        <h3>
          Status: <strong>{status.replace(/_/g, ' ').toUpperCase()}</strong>
        </h3>
        {status !== 'completed' && status !== 'cancelled' && eta !== null && (
             <p>Estimated arrival: <strong>{eta} minutes</strong></p>
        )}
        {awaitingPayment && (
          <Button size="small" onClick={() => setIsPaymentOpen(true)}>Pay now</Button>
        )}
      </div>

      <div className="tracking-content">
        {/* Counter Offer Alert */}
        {status === 'assigned' && serviceRequest.pricing?.mechanicPrice && serviceRequest.pricing.mechanicPrice !== serviceRequest.pricing.customerOffer && (
            <div className="counter-offer-alert" style={{ background: '#fff3cd', padding: '1rem', marginBottom: '1rem', borderRadius: '8px', border: '1px solid #ffeeba', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
                <h4 style={{ margin: 0, color: '#856404' }}>New Price Proposal</h4>
                <p style={{ margin: '0.5rem 0 0', color: '#856404' }}>
                Mechanic proposes <strong>PKR {serviceRequest.pricing.mechanicPrice}</strong> (Original: {serviceRequest.pricing.customerOffer})
                </p>
            </div>
            <Button onClick={handleAcceptOffer} size="small">Accept New Price</Button>
            </div>
        )}

        {/* Left: Map */}
        <div className="map-section">
          <InteractiveMap 
             userLocation={serviceRequest.location?.coordinates ? { lat: serviceRequest.location.coordinates[0], lng: serviceRequest.location.coordinates[1] } : null}
             mechanics={mechanic?.user?.location?.coordinates ? [{
               id: mechanic._id,
               name: mechanic.user.name,
               location: { lat: mechanic.user.location.coordinates[0], lng: mechanic.user.location.coordinates[1] }
             }] : []}
          />
          
          {/* Floating Chat Button */}
          {mechanic && (
            <div className="map-overlay-actions">
               <button className="chat-toggle-btn" onClick={() => setIsChatOpen(!isChatOpen)}>
                 {isChatOpen ? 'Close Chat' : 'Chat with Mechanic'}
               </button>
            </div>
          )}
          
          {isChatOpen && mechanic && (
            <div className="floating-chat-container">
              <ChatWindow mechanicName={mechanicName} currentUserRole="customer" />
            </div>
          )}
        </div>

        {/* Right: Details */}
        <div className="details-section">
          <StatusProgressBar status={status} />
          
          <TrackingDetailsCard 
            mechanic={mechanic}
            serviceRequest={serviceRequest}
            onCancel={handleCancel}
          />
        </div>
      </div>

      {/* Modals */}
      <PaymentModal
        isOpen={isPaymentOpen}
        amount={serviceRequest.pricing?.finalPrice ?? serviceRequest.pricing?.customerOffer}
        serviceRequestId={serviceId}
        onClose={() => setIsPaymentOpen(false)}
        onSuccess={handlePaymentSuccess}
      />

      <RatingModal
        isOpen={isRatingOpen}
        mechanicName={mechanic?.user?.name}
        onClose={() => setIsRatingOpen(false)}
        onSubmit={handleRatingSubmit}
      />
    </div>
  );
};


export default TrackingPage;
