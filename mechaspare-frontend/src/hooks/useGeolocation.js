import { useState, useCallback } from 'react';

// getCurrentLocation is stable (useCallback) so effects that depend on it run
// once. Before, it was recreated on every render, which made the request page
// ask for the position in an endless loop.
const useGeolocation = () => {
  const [location, setLocation] = useState({
    loaded: false,
    coordinates: { lat: "", lng: "" },
    error: null,
  });

  const getCurrentLocation = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setLocation({ loaded: true, coordinates: { lat: "", lng: "" }, error: { code: 0, message: "Geolocation not supported" } });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => setLocation({
        loaded: true,
        coordinates: { lat: position.coords.latitude, lng: position.coords.longitude },
        error: null,
      }),
      (error) => setLocation({
        loaded: true,
        coordinates: { lat: "", lng: "" },
        error: { code: error.code, message: error.message },
      }),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }, []);

  return { location, getCurrentLocation };
};

export default useGeolocation;
