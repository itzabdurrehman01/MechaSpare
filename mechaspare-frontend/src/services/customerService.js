// src/services/customerService.js
// Saved places, favourite mechanics and uploads for customers.
import api from './apiService';

const fail = (e, fallback) => new Error(e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || fallback);
const call = async (fn, fallback) => { try { return (await fn()).data; } catch (e) { throw fail(e, fallback); } };

export const customerService = {
  places: () => call(() => api.get('/users/places'), 'Could not load your places').then((d) => d.places),
  savePlace: (place) => call(() => api.post('/users/places', place), 'Could not save this place').then((d) => d.places),
  removePlace: (id) => call(() => api.delete(`/users/places/${id}`), 'Could not remove this place').then((d) => d.places),

  favorites: () => call(() => api.get('/users/favorites'), 'Could not load your favourites').then((d) => d.favorites),
  addFavorite: (mechanicId) => call(() => api.post(`/users/favorites/${mechanicId}`), 'Could not add to favourites').then((d) => d.favorites),
  removeFavorite: (mechanicId) => call(() => api.delete(`/users/favorites/${mechanicId}`), 'Could not remove from favourites').then((d) => d.favorites),

  /** Upload a file; kind: request-photo | voice-note | mechanic-document */
  upload: (kind, file) => {
    const form = new FormData();
    form.append('file', file);
    return call(() => api.post(`/uploads/${kind}`, form, { headers: { 'Content-Type': 'multipart/form-data' } }), 'Could not upload the file');
  },
};
