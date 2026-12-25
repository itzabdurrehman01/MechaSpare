import api from './apiService';

const requestService = async (requestDetails) => {
  try {
    const { vehicle, issue, details, offer, scheduleDate, location, mechanicId, finalPrice } = requestDetails;

    const payload = {
      serviceType: 'repair',
      vehicle: {
        make: typeof vehicle === 'string' ? vehicle : vehicle?.make || 'Unknown',
        model: typeof vehicle === 'string' ? vehicle : vehicle?.model || 'Unknown',
        year: Number(new Date().getFullYear())
      },
      issue: `${issue || 'Service request'}${details ? ' - ' + details : ''}`.slice(0, 500),
      location: {
        type: 'Point',
        coordinates: [Number(location?.lat), Number(location?.lng)]
      },
      pricing: {
        customerOffer: Number(offer) || 0,
        finalPrice: finalPrice ? Number(finalPrice) : undefined
      },
      mechanic: mechanicId || undefined,
      schedule: scheduleDate || null
    };

    const response = await api.post('/services/request', payload);
    return response.data.serviceRequest;
  } catch (error) {
    console.error('Service request error:', error.response?.data?.message || error.message, error.response?.data?.errors);
    throw new Error(error.response?.data?.message || "Failed to create service request");
  }
};

const getServiceStatus = async (serviceId) => {
  try {
    const response = await api.get(`/services/${serviceId}/status`);
    return response.data.serviceRequest;
  } catch (error) {
    console.error('Get service status error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to get service status");
  }
};

const getServiceHistory = async () => {
  try {
    const response = await api.get('/users/service-history');
    return response.data.services;
  } catch (error) {
    console.error('Get service history error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to get service history");
  }
};

const getNearbyMechanics = async (location, userOffer) => {
  try {
    const response = await api.post('/services/nearby-mechanics', {
      location: {
        coordinates: [location.lat, location.lng]
      },
      customerOffer: userOffer
    });
    return response.data.mechanics;
  } catch (error) {
    console.error('Get nearby mechanics error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to find nearby mechanics");
  }
};

const assignMechanic = async (serviceId, mechanicId, finalPrice) => {
  try {
    const response = await api.post(`/services/${serviceId}/assign-mechanic`, {
      mechanicId,
      finalPrice
    });
    return response.data.serviceRequest;
  } catch (error) {
    console.error('Assign mechanic error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to assign mechanic");
  }
};

const cancelService = async (serviceId, reason) => {
  try {
    const response = await api.put(`/services/${serviceId}/cancel`, {
      reason
    });
    return response.data.serviceRequest;
  } catch (error) {
    console.error('Cancel service error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to cancel service");
  }
};

const rateService = async (serviceId, rating, comment, tags = []) => {
  try {
    const response = await api.post(`/services/${serviceId}/rate`, {
      rating,
      comment,
      tags
    });
    return response.data;
  } catch (error) {
    console.error('Rate service error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to rate service");
  }
};

const getReviews = async () => {
  try {
    const response = await api.get('/mechanics/reviews');
    return response.data;
  } catch (error) {
    console.error('Get reviews error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to get reviews");
  }
};

const getMechanicJobs = async (status, page = 1) => {
  try {
    const response = await api.get(`/mechanics/jobs?status=${status || ''}&page=${page}`);
    return response.data;
  } catch (error) {
    console.error('Get mechanic jobs error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to get jobs");
  }
};

const getAvailableJobs = async (maxDistance = 50) => {
  try {
    const response = await api.get(`/mechanics/available-jobs?maxDistance=${maxDistance}`);
    return response.data;
  } catch (error) {
    console.error('Get available jobs error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to get available jobs");
  }
};

const bidJob = async (jobId, amount) => {
  try {
    const response = await api.post(`/mechanics/jobs/${jobId}/bid`, { amount });
    return response.data;
  } catch (error) {
    console.error('Bid job error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to submit bid");
  }
};

const updateJobStatus = async (jobId, status, data) => {
  try {
    const payload = { status };
    if (typeof data === 'string') {
      payload.notes = data;
    } else if (typeof data === 'object') {
      if (data.notes) payload.notes = data.notes;
      if (data.finalPrice) payload.finalPrice = data.finalPrice;
    }

    const response = await api.put(`/mechanics/jobs/${jobId}/status`, payload);
    return response.data.job;
  } catch (error) {
    console.error('Update job status error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to update job status");
  }
};

const counterOfferJob = async (jobId, amount) => {
  try {
    const response = await api.put(`/mechanics/jobs/${jobId}/counter-offer`, { amount });
    return response.data.job;
  } catch (error) {
    console.error('Counter offer error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to send counter offer");
  }
};

const acceptMechanicOffer = async (serviceId) => {
  try {
    const response = await api.put(`/services/${serviceId}/accept-offer`);
    return response.data.serviceRequest;
  } catch (error) {
    console.error('Accept offer error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to accept offer");
  }
};

const getEarnings = async () => {
  try {
    const response = await api.get('/mechanics/earnings');
    return response.data;
  } catch (error) {
    console.error('Get earnings error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to get earnings");
  }
};

const getProfile = async () => {
  try {
    const response = await api.get('/mechanics/profile');
    return response.data.mechanic;
  } catch (error) {
    console.error('Get profile error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to get profile");
  }
};

const updateProfile = async (data) => {
  try {
    const response = await api.put('/mechanics/profile', data);
    return response.data.mechanic;
  } catch (error) {
    console.error('Update profile error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to update profile");
  }
};

const updateBankDetails = async (details) => {
  try {
    const response = await api.put('/mechanics/bank-details', details);
    return response.data.mechanic;
  } catch (error) {
    console.error('Update bank details error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to update bank details");
  }
};

const acceptJob = async (jobId) => {
  try {
    const response = await api.put(`/mechanics/jobs/${jobId}/accept`, {});
    return response.data.job;
  } catch (error) {
    throw new Error(error.response?.data?.message || "Failed to accept job");
  }
};

const updateAvailability = async (isAvailable) => {
  try {
    const response = await api.put('/mechanics/availability', { isAvailable });
    return response.data.availability;
  } catch (error) {
    throw new Error(error.response?.data?.message || "Failed to update availability");
  }
};

export const mechanicService = {
  requestService,
  acceptJob,
  updateAvailability,
  getServiceStatus,
  getServiceHistory,
  getNearbyMechanics,
  assignMechanic,
  cancelService,
  rateService,
  getReviews,
  getMechanicJobs,
  getAvailableJobs,
  bidJob,
  updateJobStatus,
  counterOfferJob,
  acceptMechanicOffer,
  getEarnings,
  getProfile,
  updateProfile,
  updateBankDetails
};