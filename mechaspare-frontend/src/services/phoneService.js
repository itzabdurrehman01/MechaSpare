// src/services/phoneService.js
import api from './apiService';

const fail = (e, fallback) => new Error(e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || e.message || fallback);

export const phoneService = {
  sendCode: async () => {
    try { return (await api.post('/auth/phone/send-code')).data; } catch (e) { const err = fail(e, 'Could not send the code'); err.retryAfter = e.response?.data?.retryAfter; throw err; }
  },
  verify: async (code) => {
    try { return (await api.post('/auth/phone/verify', { code })).data; } catch (e) { throw fail(e, 'Could not check the code'); }
  },
};
