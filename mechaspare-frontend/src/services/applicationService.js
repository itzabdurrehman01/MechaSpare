// src/services/applicationService.js — applying to become a mechanic.
import api from './apiService';

const call = async (fn, fallback) => {
  try {
    return (await fn()).data;
  } catch (e) {
    throw new Error(e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || fallback);
  }
};

export const applicationService = {
  get: () => call(() => api.get('/mechanic-application'), 'Could not load your application'),
  save: (details) => call(() => api.put('/mechanic-application', details), 'Could not save your details'),
  submit: () => call(() => api.post('/mechanic-application/submit'), 'Could not send your application'),
};
