// src/services/sparePartsService.js
import api from './apiService';

const getSpareParts = async (filters = {}) => {
  try {
    const response = await api.get('/spare-parts', { params: filters });
    return response.data;
  } catch (error) {
    console.error('Get spare parts error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to fetch spare parts");
  }
};

const getSparePartById = async (partId) => {
  try {
    const response = await api.get(`/spare-parts/${partId}`);
    return response.data.sparePart;
  } catch (error) {
    console.error('Get spare part error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to fetch spare part");
  }
};

const getCategories = async () => {
  try {
    const response = await api.get('/spare-parts/categories/list');
    return response.data.categories;
  } catch (error) {
    console.error('Get categories error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to fetch categories");
  }
};

const getBrands = async () => {
  try {
    const response = await api.get('/spare-parts/brands/list');
    return response.data.brands;
  } catch (error) {
    console.error('Get brands error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to fetch brands");
  }
};

const getFeaturedParts = async () => {
  try {
    const response = await api.get('/spare-parts/featured');
    return response.data.spareParts;
  } catch (error) {
    console.error('Get featured parts error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to fetch featured parts");
  }
};

const addReview = async (partId, rating, comment) => {
  try {
    const response = await api.post(`/spare-parts/${partId}/reviews`, {
      rating,
      comment
    });
    return response.data;
  } catch (error) {
    console.error('Add review error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to add review");
  }
};

const createSparePart = async (partData) => {
  try {
    const response = await api.post('/spare-parts', partData);
    return response.data.sparePart;
  } catch (error) {
    console.error('Create spare part error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to create spare part");
  }
};

const updateSparePart = async (partId, partData) => {
  try {
    const response = await api.put(`/spare-parts/${partId}`, partData);
    return response.data.sparePart;
  } catch (error) {
    console.error('Update spare part error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to update spare part");
  }
};

const deleteSparePart = async (partId) => {
  try {
    const response = await api.delete(`/spare-parts/${partId}`);
    return response.data;
  } catch (error) {
    console.error('Delete spare part error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to delete spare part");
  }
};

export const sparePartsService = {
  getSpareParts,
  getSparePartById,
  getCategories,
  getBrands,
  getFeaturedParts,
  addReview,
  createSparePart,
  updateSparePart,
  deleteSparePart,
};
