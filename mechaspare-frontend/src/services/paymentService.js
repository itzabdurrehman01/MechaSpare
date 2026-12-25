// src/services/paymentService.js
import api from './apiService';

const fail = (e, fallback) => new Error(e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || fallback);

// Send the browser to the provider: a plain redirect, or a signed form post.
const perform = (action) => {
  if (action.type === 'redirect') {
    window.location.assign(action.url);
    return;
  }
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = action.action;
  Object.entries(action.fields || {}).forEach(([name, value]) => {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value ?? '';
    form.appendChild(input);
  });
  document.body.appendChild(form);
  form.submit();
};

export const paymentService = {
  /** Online methods the server accepts right now: [{ id, label }] */
  methods: async () => {
    try { return (await api.get('/payments/methods')).data.methods || []; } catch { return []; }
  },

  /** Start an online payment and leave for the provider's page. */
  payOnline: async ({ kind, ref, provider, tip }) => {
    let data;
    try { data = (await api.post('/payments/checkout', { kind, ref, provider, tip: tip || undefined })).data; } catch (e) { throw fail(e, 'Could not start the payment'); }
    perform(data.action);
    return data.paymentId;
  },

  status: async (id) => {
    try { return (await api.get(`/payments/${id}`)).data.payment; } catch (e) { throw fail(e, 'Could not load the payment'); }
  },

  completeTest: async (id, outcome) => {
    try { return (await api.post(`/payments/test/${id}/complete`, { outcome })).data; } catch (e) { throw fail(e, 'Could not finish the test payment'); }
  },

  /** Cash, or a transfer the customer already made: record it against the job. */
  confirmPayment: async (paymentData) => {
    try { return (await api.post('/payments/confirm-payment', paymentData)).data.payment; } catch (e) { throw fail(e, 'Failed to confirm payment'); }
  },

  getPaymentHistory: async (page = 1, limit = 10) => {
    try { return (await api.get('/payments/history', { params: { page, limit } })).data; } catch (e) { throw fail(e, 'Failed to fetch payment history'); }
  },
};
