// src/services/docsService.js
import api from './apiService';
import { uploadFile } from './uploadFile';

const fail = (e, fallback) => new Error(e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || fallback);
const call = async (fn, fallback) => { try { return (await fn()).data; } catch (e) { throw fail(e, fallback); } };

export const DOC_LABELS = { cnic_front: 'CNIC (front)', cnic_back: 'CNIC (back)', license: 'Driving or trade licence', work_demo: 'Work demo', workshop: 'Workshop or tools photo', experience: 'Certificate or proof of experience' };

export const docsService = {
  mine: () => call(() => api.get('/mechanic-docs/mine'), 'Could not load your documents'),
  upload: async (type, file) => {
    const { key } = await call(() => uploadFile(type === 'work_demo' ? 'work-demo' : 'mechanic-document', file), 'Could not upload the file');
    return call(() => api.put(`/mechanic-docs/mine/${type}`, { key }), 'Could not save the document');
  },
  /** { status, note, dueAt, blocked } */
  selfie: () => call(() => api.get('/mechanic-docs/selfie'), 'Could not load your selfie check'),
  selfiePrompt: () => call(() => api.post('/mechanic-docs/selfie/prompt'), 'Could not start the selfie check'),
  sendSelfie: async (file) => {
    const { key } = await call(() => uploadFile('selfie', file), 'Could not upload the file');
    return call(() => api.post('/mechanic-docs/selfie', { key }), 'Could not send your selfie');
  },
  selfies: () => call(() => api.get('/mechanic-docs/selfies'), 'Could not load the selfies').then((d) => d.selfies),
  selfieOf: (mechanicId) => call(() => api.get(`/mechanic-docs/selfies/${mechanicId}`), 'Could not load the selfie').then((d) => d.selfie),
  reviewSelfie: (mechanicId, id, status, note) => call(() => api.put(`/mechanic-docs/selfies/${mechanicId}/${id}`, { status, note }), 'Could not save the review').then((d) => d.selfie),
  /** A private photo to show on the page. The caller frees it with URL.revokeObjectURL. */
  photo: (key) => call(() => api.get('/mechanic-docs/file', { params: { key }, responseType: 'blob' }), 'Could not open the file').then((b) => URL.createObjectURL(b)),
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
