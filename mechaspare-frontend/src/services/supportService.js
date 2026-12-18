// src/services/supportService.js
import api from './apiService';

const fail = (e, fallback) => new Error(e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || fallback);

export const supportService = {
  send: async ({ name, email, subject, message, category }) => {
    try { return (await api.post('/support/tickets', { name, email, subject, message, category })).data.ticket; }
    catch (e) { throw fail(e, 'Could not send your message'); }
  },
  mine: async () => {
    try { return (await api.get('/support/tickets/mine')).data.tickets || []; }
    catch (e) { throw fail(e, 'Could not load your messages'); }
  },
  all: async (status) => {
    try { return (await api.get('/support/tickets', { params: status ? { status } : {} })).data.tickets || []; }
    catch (e) { throw fail(e, 'Could not load tickets'); }
  },
  setStatus: async (id, status) => {
    try { return (await api.put(`/support/tickets/${id}/status`, { status })).data.ticket; }
    catch (e) { throw fail(e, 'Could not update ticket'); }
  },
};
