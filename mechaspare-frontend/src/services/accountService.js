// src/services/accountService.js
import api from './apiService';

const fail = (e, fallback) => new Error(e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || fallback);

// Notifications and emails follow the language chosen on the site. Only a change
// made on this device is sent, so two devices don't keep overwriting each other.
const LANGUAGE_SENT = 'mechaspare-language-sent';
export const syncLanguage = async (userId, language) => {
  const mark = `${userId}:${language}`;
  if (!userId || localStorage.getItem(LANGUAGE_SENT) === mark) return;
  try {
    await api.put('/users/language', { language });
    localStorage.setItem(LANGUAGE_SENT, mark);
  } catch { /* tried again next time the site opens */ }
};

export const accountService = {
  updateProfile: async (data) => {
    try { return (await api.put('/users/profile', data)).data.user; } catch (e) { throw fail(e, 'Could not save your details'); }
  },
  changePassword: async (currentPassword, newPassword) => {
    try { 
      const { data } = await api.put('/auth/change-password', { currentPassword, newPassword });
      if (data.token) localStorage.setItem('token', data.token); // the old sign-in stopped working
      return data;
    } catch (e) { throw fail(e, 'Could not change your password'); }
  },
  deactivate: async () => {
    try { return (await api.delete('/users/account')).data; } catch (e) { throw fail(e, 'Could not close your account'); }
  },
  serviceHistory: async () => {
    try { return (await api.get('/users/service-history')).data.services || []; } catch (e) { throw fail(e, 'Could not load your services'); }
  },
};
