// src/services/accountService.js
import api from './apiService';

const fail = (e, fallback) => new Error(e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || fallback);

export const accountService = {
  updateProfile: async (data) => {
    try { return (await api.put('/users/profile', data)).data.user; } catch (e) { throw fail(e, 'Could not save your details'); }
  },
  changePassword: async (currentPassword, newPassword) => {
    try { return (await api.put('/auth/change-password', { currentPassword, newPassword })).data; } catch (e) { throw fail(e, 'Could not change your password'); }
  },
  deactivate: async () => {
    try { return (await api.delete('/users/account')).data; } catch (e) { throw fail(e, 'Could not close your account'); }
  },
  serviceHistory: async () => {
    try { return (await api.get('/users/service-history')).data.services || []; } catch (e) { throw fail(e, 'Could not load your services'); }
  },
};
