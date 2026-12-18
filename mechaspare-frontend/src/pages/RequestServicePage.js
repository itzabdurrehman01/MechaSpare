import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useGeolocation from '../hooks/useGeolocation';
import useAuth from '../hooks/useAuth';
import { mechanicService } from '../services/mechanicService';
import { locationService } from '../services/locationService';
import { useToast } from '../contexts/ToastContext';
import MapPanelLayout from '../components/Layout/MapPanelLayout';
import InteractiveMap from '../components/Map/InteractiveMap';
import SideRequestPanel from '../components/ServiceRequest/SideRequestPanel';
import LoadingSpinner from '../components/UI/LoadingSpinner';
import MechanicProfileModal from '../components/Mechanic/MechanicProfileModal';
import { calculateDistance } from '../utils/helpers';
import './RequestServicePage.scss';

const RequestServicePage = () => {
    const { location, getCurrentLocation } = useGeolocation();
    const navigate = useNavigate();
    const { showToast } = useToast();

    const [requestLocation, setRequestLocation] = useState(null); 
    const [step, setStep] = useState(0);
    const [formData, setFormData] = useState({ vehicle: '', issue: '', details: '', offer: '', scheduleDate: null });
    const [nearbyMechanics, setNearbyMechanics] = useState([]);
    const [selectedMechanic, setSelectedMechanic] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const [serviceRequestId, setServiceRequestId] = useState(null);
    
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalMechanic, setModalMechanic] = useState(null);

    const { user } = useAuth();

    useEffect(() => {
        getCurrentLocation();
    }, [getCurrentLocation]);

    useEffect(() => {
        if (location.loaded && location.coordinates.lat && location.coordinates.lng) {
            setRequestLocation(location.coordinates);
        }
        if (location.error) {
            // Don't block the page: start from the saved address (or Islamabad)
            // and let the user search for where they are.
            const saved = user?.location?.coordinates;
            const fallback = Array.isArray(saved) && saved.length === 2
                ? { lat: Number(saved[0]), lng: Number(saved[1]) }
                : { lat: 33.6844, lng: 73.0479 };
            setRequestLocation((current) => current || fallback);
            showToast("We couldn't detect your location. Search for your address or move the map to where you are.", 'info');
        }
    }, [location, showToast, user]);

    // Polling for bids
    useEffect(() => {
        let interval;
        if (step === 3 && serviceRequestId) {
            const fetchBids = async () => {
                try {
                    const service = await mechanicService.getServiceStatus(serviceRequestId);
                    if (service.bids && service.bids.length > 0) {
                        const formattedMechanics = service.bids.filter(bid => bid.mechanic?.user && bid.status !== 'rejected').map(bid => {
                            // The app stores coordinates as [lat, lng].
                            const coords = bid.mechanic?.user?.location?.coordinates;
                            const distanceKm = Array.isArray(coords) && coords.length === 2
                                ? calculateDistance(requestLocation.lat, requestLocation.lng, coords[0], coords[1])
                                : 0;

                            return {
                                id: bid.mechanic._id,
                                name: bid.mechanic.user.name,
                                phone: bid.mechanic.user.phone,
                                avatar: bid.mechanic.user.avatar,
                                rating: bid.mechanic.rating?.average || 0,
                                location: bid.mechanic.user.location,
                                eta: Math.round(distanceKm * 2) + 5, // Rough estimate
                                distance: distanceKm.toFixed(1),
                                finalPrice: bid.price,
                                status: bid.price <= formData.offer ? 'accepted' : 'counter-offer'
                            };
                        });
                        setNearbyMechanics(formattedMechanics);
                    }
                } catch (err) {
                    console.error("Error polling bids:", err);
                }
            };

            fetchBids(); // Initial fetch
            interval = setInterval(fetchBids, 3000); // Poll every 3 seconds
        }
        return () => clearInterval(interval);
    }, [step, serviceRequestId, requestLocation, formData.offer]);

    const handleStepChange = (nextStep, locationType) => {
      if (locationType === 'current') {
        if (!requestLocation) memoizedGetCurrentLocation();
        setStep(nextStep);
      } else {
        setStep(nextStep);
      }
    };
    
    const handleLocationSelect = useCallback((coords) => {
        if (coords && typeof coords.lat === "number" && typeof coords.lng === "number") {
            setRequestLocation(coords);
            setStep(1);
            showToast("Location selected!", 'success');
        } else {
            showToast("Invalid location selected.", "error");
        }
    }, [showToast]);

    const handleFormSubmit = async () => {
        if (!requestLocation || typeof requestLocation.lat !== "number" || typeof requestLocation.lng !== "number") {
            showToast("Location is not set. Please select a valid location.", 'error');
            return;
        }
        setIsLoading(true);
        try {
             // Create Service Request (Broadcast)
             const service = await mechanicService.requestService({
                ...formData,
                location: requestLocation,
                offer: formData.offer
            });
            setServiceRequestId(service._id);
            setNearbyMechanics([]); // Clear previous results
            setStep(3);
            showToast("Request sent! Waiting for mechanics...", 'success');
        } catch (err) {
            console.error("Error creating request:", err);
            showToast(err.message || "An error occurred. Please try again.", 'error');
        } finally {
            setIsLoading(false);
        }
    };
    
    const handleMarkerClick = useCallback((mechanic) => {
        setModalMechanic(mechanic);
        setIsModalOpen(true);
    }, []);

    const handleConfirmRequest = async () => {
        setIsLoading(true);
        try {
            const service = await mechanicService.assignMechanic(
                serviceRequestId,
                selectedMechanic.id,
                selectedMechanic.finalPrice,
            );
            showToast(`Booking confirmed with ${selectedMechanic.name}!`, 'success');
            navigate(`/track/${service._id}`);
        } catch (err) {
            showToast(err.message || "Failed to confirm booking. Please try again.", 'error');
            setIsLoading(false);
        }
    };

    // ✅ Fix: Prevent rendering if no valid coordinates
    if (
        !requestLocation ||
        typeof requestLocation.lat !== "number" ||
        typeof requestLocation.lng !== "number"
    ) {
        return <LoadingSpinner />;
    }
    
    const panelProps = {
        step,
        onStepChange: handleStepChange,
        formData,
        setFormData,
        onFormSubmit: handleFormSubmit,
        nearbyMechanics,
        onSelectMechanic: setSelectedMechanic,
        onViewProfile: handleMarkerClick,
        selectedMechanic,
        onConfirmRequest: handleConfirmRequest,
        isLoading,
        onLocationSelect: handleLocationSelect,
    };

    return (
        <div className="request-service-page-container">
            <div className="desktop-layout-wrapper">
                <MapPanelLayout 
                    panelContent={<SideRequestPanel {...panelProps} />}
                    mapContent={
                        <InteractiveMap 
                            userLocation={requestLocation}
                            mechanics={nearbyMechanics}
                            onMarkerClick={handleMarkerClick}
                        />
                    }
                />
            </div>
            
            <div className="mobile-layout-wrapper">
                 <InteractiveMap 
                    userLocation={requestLocation}
                    mechanics={nearbyMechanics}
                    onMarkerClick={handleMarkerClick}
                />
                <SideRequestPanel {...panelProps} />
            </div>

            {isModalOpen && <MechanicProfileModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} mechanic={modalMechanic} />}
        </div>
    );
};

export default RequestServicePage;
