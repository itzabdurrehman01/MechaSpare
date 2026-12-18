// src/services/locationService.js
import axios from 'axios';

// --- THIS IS THE NEW AUTOCOMPLETE API KEY ---
const GEOAPIFY_API_KEY = 'YOUR_GEOAPIFY_API_KEY'; // Get a free key from geoapify.com

/**
 * Provides real-time address suggestions as the user types.
 * @param {string} query The partial address to search for.
 * @returns {Promise<Array>} A list of suggestion objects.
 */
const getAddressSuggestions = async (query) => {
  if (!query || query.length < 3) return [];

  // We add a filter to prioritize results within Pakistan
  const endpoint = `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(query)}&filter=countrycode:pk&apiKey=${GEOAPIFY_API_KEY}`;
  
  try {
    const response = await axios.get(endpoint);
    if (response.data && response.data.features) {
      // Map the complex API response to a simple format we can use
      return response.data.features.map(feature => ({
        id: feature.properties.place_id,
        address: feature.properties.formatted,
        coords: {
          lat: feature.properties.lat,
          lng: feature.properties.lon,
        }
      }));
    }
    return [];
  } catch (error) {
    console.error("Autocomplete API error:", error);
    return []; // Return empty array on error to prevent crashes
  }
};

export const locationService = {
  getAddressSuggestions,
};