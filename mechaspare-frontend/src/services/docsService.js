// src/services/docsService.js
import api from './apiService';

const fail = (e, fallback) => new Error(e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || fallback);
const call = async (fn, fallback) => { try { return (await fn()).data; } catch (e) { throw fail(e, fallback); } };

export const DOC_LABELS = { cnic_front: 'CNIC (front)', cnic_back: 'CNIC (back)', license: 'Driving or trade licence', workshop: 'Workshop or tools photo' };

export const docsService = {
  mine: () => call(() => api.get('/mechanic-docs/mine'), 'Could not load your documents'),
  upload: async (type, file) => {
    const form = new FormData();
    form.append('file', file);
    const { key } = await call(() => api.post('/uploads/mechanic-document', form, { headers: { 'Content-Type': 'multipart/form-data' } }), 'Could not upload the file');
    return call(() => api.put(`/mechanic-docs/mine/${type}`, { key }), 'Could not save the document');
  },
  forMechanic: (mechanicId) => call(() => api.get(`/mechanic-docs/review/${mechanicId}`), 'Could not load documents'),
  review: (mechanicId, docId, status, note) => call(() => api.put(`/mechanic-docs/review/${mechanicId}/${docId}`, { status, note }), 'Could not save the review'),
  /** Private files need the sign-in token, so fetch and open as a blob. */
  open: async (key) => {
    const win = window.open('', '_blank');
    try {
      const res = await api.get('/mechanic-docs/file', { params: { key }, responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      if (win) win.location.href = url; else window.location.assign(url);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      if (win) win.close();
      throw fail(e, 'Could not open the file');
    }
  },
};
