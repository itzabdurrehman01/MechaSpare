// src/services/sparePartsService.js
import api from './apiService';

// Simple inline placeholder so parts without a working image still look tidy.
// Simple generated artwork so parts without a photo still look tidy:
// a category-coloured tile with a gear mark and the part name.
const CATEGORY_TINT = {
  Engine: ['#fdeccd', '#c98a00'], Brakes: ['#fbe3e1', '#b32a23'], Electrical: ['#e3ebff', '#1f5eff'],
  Transmission: ['#e8e3f7', '#5b3fb5'], Suspension: ['#dff3e6', '#1f7a45'], Tyres: ['#e4e6e9', '#343b44'],
  Body: ['#efe7dc', '#8a5a2b'], Interior: ['#f3e4ef', '#9b2f78'], Exterior: ['#dcf0f3', '#1c7a8a'],
};
export const placeholderImage = (label = 'Spare Part', category = '') => {
  const text = String(label).replace(/[<>&"']/g, '').slice(0, 26);
  const [bg, ink] = CATEGORY_TINT[category] || ['#eef2f7', '#475569'];
  const teeth = Array.from({ length: 8 }, (_, i) => `<rect x="192" y="92" width="16" height="30" rx="3" transform="rotate(${i * 45} 200 160)"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">`
    + `<rect width="400" height="400" fill="${bg}"/>`
    + `<g fill="${ink}" opacity="0.9">${teeth}<circle cx="200" cy="160" r="52"/></g>`
    + `<circle cx="200" cy="160" r="22" fill="${bg}"/>`
    + `<text x="200" y="278" font-family="Arial, sans-serif" font-weight="700" font-size="22" fill="${ink}" text-anchor="middle">${text}</text>`
    + (category ? `<text x="200" y="308" font-family="Arial, sans-serif" font-size="15" fill="${ink}" opacity="0.7" text-anchor="middle">${category}</text>` : '')
    + `</svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
};

// Uploaded photos are stored as /uploads/...; they live on the backend, not the website.
const API_ORIGIN = (process.env.REACT_APP_API_BASE_URL || 'http://localhost:5000/api').replace(/\/api\/?$/, '');
export const resolveAssetUrl = (url) => (typeof url === 'string' && url.startsWith('/uploads/') ? `${API_ORIGIN}${url}` : url);

const usableUrl = (url) => typeof url === 'string' && url.trim() && !url.includes('via.placeholder.com');

// The API returns images as [{url, alt}] and rating as {average, count};
// pages expect plain image URLs, a numeric rating and an `id`.
export const normalizePart = (part) => {
  if (!part) return part;
  const images = (part.images || [])
    .map((img) => (typeof img === 'string' ? img : img?.url))
    .filter(usableUrl)
    .map(resolveAssetUrl);
  if (images.length === 0) images.push(placeholderImage(part.name, part.category));
  const rating = typeof part.rating === 'object' && part.rating !== null ? part.rating.average : part.rating;
  const reviewList = Array.isArray(part.reviews) ? part.reviews : [];
  const reviewCount = typeof part.rating === 'object' && part.rating !== null
    ? part.rating.count
    : (Array.isArray(part.reviews) ? part.reviews.length : part.reviews);
  return {
    ...part,
    id: part._id || part.id,
    images,
    image: images[0],
    rating: Number(rating) || 0,
    reviews: Number(reviewCount) || 0,
    reviewList
  };
};

// Map the shop's filter/sort state onto the API's query parameters.
const toQueryParams = (filters = {}) => {
  const params = {};
  Object.entries(filters).forEach(([key, value]) => {
    if (value === '' || value === null || value === undefined) return;
    if (key === 'searchQuery') params.search = value;
    else params[key] = value;
  });
  if (params.sortBy === 'price-asc' || params.sortBy === 'price-desc') {
    params.sortOrder = params.sortBy === 'price-asc' ? 'asc' : 'desc';
    params.sortBy = 'price';
  } else if (params.sortBy === 'popularity') {
    params.sortBy = 'rating';
  }
  return params;
};

const getSpareParts = async (filters = {}) => {
  try {
    const response = await api.get('/spare-parts', { params: toQueryParams(filters) });
    return { ...response.data, spareParts: (response.data.spareParts || []).map(normalizePart) };
  } catch (error) {
    console.error('Get spare parts error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to fetch spare parts");
  }
};

const getSparePartById = async (partId) => {
  try {
    const response = await api.get(`/spare-parts/${partId}`);
    return normalizePart(response.data.sparePart);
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
    return (response.data.spareParts || []).map(normalizePart);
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
