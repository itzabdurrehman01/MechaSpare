import api from './apiService';

// Placeholder functions for mechanic and service-related API calls.

const requestService = async (requestDetails) => {
  // const response = await api.post('/services/request', requestDetails);
  // return response.data;

  // Mock response
  console.log("Requesting service:", requestDetails);
  await new Promise(resolve => setTimeout(resolve, 1000));
  return {
    id: `srv_${Date.now()}`,
    status: 'Searching for mechanic',
    requestDetails,
    mechanic: null,
    eta: null,
  };
};

const getServiceStatus = async (serviceId) => {
  // const response = await api.get(`/services/${serviceId}/status`);
  // return response.data;

  // Mock response with random status progression
  console.log("Fetching status for:", serviceId);
  await new Promise(resolve => setTimeout(resolve, 1500));
  const statuses = ['Mechanic Assigned', 'On The Way', 'Arrived'];
  const randomStatus = statuses[Math.floor(Math.random() * statuses.length)];
  return {
    id: serviceId,
    status: randomStatus,
    mechanic: {
      id: 'mech_123',
      name: 'Ali Hassan',
      rating: 4.8,
      vehicle: 'Honda CD70',
      location: { lat: 33.6844, lng: 73.0479 }, // Islamabad coordinates
    },
    eta: Math.floor(Math.random() * 15) + 5, // 5 to 20 minutes
  };
};

const getServiceHistory = async () => {
    // const response = await api.get('/services/history');
    // return response.data;

    // Mock response
    await new Promise(resolve => setTimeout(resolve, 800));
    return [
        { id: 'srv_1', date: '2024-08-15', service: 'Flat Tire', cost: 'PKR 1500', status: 'Completed' },
        { id: 'srv_2', date: '2024-07-22', service: 'Battery Jumpstart', cost: 'PKR 2000', status: 'Completed' },
    ];
};

const getNearbyMechanics = async (location, userOffer) => {
  console.log(`Searching for mechanics with user offer: PKR ${userOffer}`);
  await new Promise(resolve => setTimeout(resolve, 2500)); // Simulate a longer search for offers

  const mechanicsData = [
    { id: 'mech_1', name: 'Ali Hassan', rating: 4.8, eta: 8, specialties: ["Toyota", "Honda"], location: { lat: 33.6944, lng: 73.0519 }, minPrice: 1200 },
    { id: 'mech_2', name: 'Zain Ahmed', rating: 4.6, eta: 12, specialties: ["Tires", "Brakes"], location: { lat: 33.6744, lng: 73.0379 }, minPrice: 1000 },
    { id: 'mech_3', name: 'Saad Malik', rating: 4.9, eta: 15, specialties: ["Electrical"], location: { lat: 33.6894, lng: 73.0299 }, minPrice: 1500 },
  ];

  // --- THIS IS THE CORE INDRIVE LOGIC SIMULATION ---
  return mechanicsData.map(mech => {
    // If user's offer is good enough, the mechanic accepts it.
    if (userOffer >= mech.minPrice) {
      return {
        ...mech,
        status: 'accepted',
        finalPrice: userOffer, // They accept the user's price
      };
    }
    // If the offer is too low, they make a counter-offer.
    else {
      return {
        ...mech,
        status: 'counter-offer',
        finalPrice: mech.minPrice + 100, // They ask for a bit more than their minimum
      };
    }
  });
};

// Add the new function to the export
export const mechanicService = {
  requestService,
  getServiceStatus,
  getServiceHistory,
  getNearbyMechanics, // <-- Add this
};