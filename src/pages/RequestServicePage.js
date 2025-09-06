import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import useGeolocation from '../hooks/useGeolocation';
import { mechanicService } from '../services/mechanicService';
import { locationService } from '../services/locationService';
import { useToast } from '../contexts/ToastContext';
import MapPanelLayout from '../components/Layout/MapPanelLayout';
import InteractiveMap from '../components/Map/InteractiveMap';
import SideRequestPanel from '../components/ServiceRequest/SideRequestPanel';
import LoadingSpinner from '../components/UI/LoadingSpinner';
import MechanicProfileModal from '../components/Mechanic/MechanicProfileModal';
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
    
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalMechanic, setModalMechanic] = useState(null);

    const memoizedGetCurrentLocation = useCallback(() => { getCurrentLocation(); }, [getCurrentLocation]);

    useEffect(() => {
        memoizedGetCurrentLocation();
    }, [memoizedGetCurrentLocation]);

    useEffect(() => {
        if (location.loaded && location.coordinates.lat && location.coordinates.lng) {
            setRequestLocation(location.coordinates);
        }
        if (location.error) {
            showToast("Could not get your location. Please enable location services.", 'error');
        }
    }, [location, showToast]);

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
        setStep(2);
        try {
            const mechanics = await mechanicService.getNearbyMechanics(requestLocation, formData.offer);
            setNearbyMechanics(mechanics);
        } catch (err) {
            showToast("An error occurred. Please try again.", 'error');
            setStep(1);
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
            const service = await mechanicService.requestService({
                ...formData,
                location: requestLocation,
                mechanicId: selectedMechanic.id,
                finalPrice: selectedMechanic.finalPrice,
            });
            showToast(`Booking confirmed with ${selectedMechanic.name}!`, 'success');
            navigate(`/track/${service.id}`);
        } catch (err) {
            showToast("Failed to send request. Please try again.", 'error');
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
