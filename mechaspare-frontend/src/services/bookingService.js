// src/services/bookingService.js
// API calls for the offer-based mechanic booking flow.

import api from './apiService';

// `data` is the server's whole answer, for screens that can do more than show the message.
const msg = (error, fallback) => Object.assign(new Error(error.response?.data?.errors?.[0]?.msg || error.response?.data?.message || error.message || fallback), { data: error.response?.data });
const call = async (fn, fallback) => {
  try { return (await fn()).data; } catch (e) { throw msg(e, fallback); }
};

export const bookingService = {
  // Places & routes
  searchPlaces: (q) => call(() => api.get('/locations/search', { params: { q } }), 'Search failed').then((d) => d.results || []),
  reverse: (lat, lng) => call(() => api.get('/locations/reverse', { params: { lat, lng } }), 'Could not find this address'),
  // { range: { min, fair, max, seen } or null, limited }
  priceRange: (params) => call(() => api.get('/area-prices/estimate', { params }), 'Could not load prices for this area'),
  route: (from, to, { turns = false } = {}) => call(() => api.get('/locations/route', { params: { from: from.join(','), to: to.join(','), ...(turns ? { turns: 1 } : {}) } }), 'No route'),

  // Customer
  getActive: () => call(() => api.get('/services/active'), 'Could not load your request').then((d) => d.serviceRequest),
  createRequest: (payload) => call(() => api.post('/services/request', payload), 'Could not send your request'),
  getOffers: (id) => call(() => api.get(`/services/${id}/offers`), 'Could not load offers'),
  changeOffer: (id, amount) => call(() => api.put(`/services/${id}/offer`, { amount }), 'Could not change your offer'),
  acceptOffer: (id, offerId) => call(() => api.post(`/services/${id}/offers/${offerId}/accept`), 'Could not accept this offer'),
  counterOffer: (id, offerId, amount) => call(() => api.put(`/services/${id}/offers/${offerId}/counter`, { amount }), 'Could not send your price'),
  declineOffer: (id, offerId) => call(() => api.post(`/services/${id}/offers/${offerId}/decline`), 'Could not decline this offer'),
  setAutoAccept: (id, on) => call(() => api.put(`/services/${id}/auto-accept`, { on }), 'Could not change this'),
  again: (id, amount) => call(() => api.post(`/services/${id}/again`, amount ? { amount } : {}), 'Could not send your request'),
  // { location, landmark, problem, issue, serviceType, amount }: only what changed
  changeDetails: (id, changes) => call(() => api.put(`/services/${id}/details`, changes), 'Could not change your request'),
  fees: () => call(() => api.get('/services/fees'), 'Could not load your fees'),
  cancel: (id, reason) => call(() => api.put(`/services/${id}/cancel`, { reason }), 'Could not cancel'),
  getStatus: (id) => call(() => api.get(`/services/${id}/status`), 'Could not load this job').then((d) => d.serviceRequest),

  messages: (id) => call(() => api.get(`/services/${id}/messages`), 'Could not load the chat').then((d) => d.messages),

  // When a job doesn't go to plan (routes/jobRules.js)
  answerExtra: (id, extraId, approve) => call(() => api.post(`/job-rules/jobs/${id}/extras/${extraId}/answer`, { approve }), 'Could not send your answer'),
  askExtra: (id, extra) => call(() => api.post(`/job-rules/jobs/${id}/extras`, extra), 'Could not send the extra cost'),
  visitOnly: (id) => call(() => api.post(`/job-rules/jobs/${id}/visit-only`), 'Could not close the job'),
  takeBackExtra: (id, extraId) => call(() => api.delete(`/job-rules/jobs/${id}/extras/${extraId}`), 'Could not take it back'),
  askGuarantee: (id, body) => call(() => api.post(`/job-rules/jobs/${id}/guarantee`, body), 'Could not ask for a free repair'),
  guarantees: () => call(() => api.get('/job-rules/guarantees'), 'Could not load free repairs').then((d) => d.guarantees),
  startGuarantee: (id) => call(() => api.post(`/job-rules/guarantees/${id}/start`), 'Could not start this').then((d) => d.job),
  refuseGuarantee: (id, reason) => call(() => api.post(`/job-rules/guarantees/${id}/decline`, { reason }), 'Could not send this'),
  reportFake: (id, note) => call(() => api.post(`/job-rules/jobs/${id}/fake`, { note }), 'Could not send the report'),
  sendAlert: (body) => call(() => api.post('/safety/alerts', body), 'Could not reach our team. Call 1122 or 15.'),
  emergencyContact: () => call(() => api.get('/safety/contact'), 'Could not load this').then((d) => d.contact),
  saveEmergencyContact: (contact) => call(() => api.put('/safety/contact', contact), 'Could not save this').then((d) => d.contact),
  trustedContacts: () => call(() => api.get('/safety/contacts'), 'Could not load this').then((d) => d.contacts),
  saveTrustedContacts: (contacts) => call(() => api.put('/safety/contacts', { contacts }), 'Could not save this').then((d) => d.contacts),
  shareJob: (id) => call(() => api.post(`/share/job/${id}`), 'Could not create a share link').then((d) => `${window.location.origin}${d.path}`),
  pause: () => call(() => api.get('/job-rules/pause'), 'Could not check your account'),

  // Mechanic
  savePhotos: (jobId, photos) => call(() => api.put(`/mechanics/jobs/${jobId}/photos`, photos), 'Could not save the photos').then((d) => d.photos),
  availableJobs: (maxDistance = 25) => call(() => api.get('/mechanics/available-jobs', { params: { maxDistance } }), 'Could not load requests').then((d) => d.jobs || []),
  skipJob: (jobId) => call(() => api.post(`/mechanics/jobs/${jobId}/skip`), 'Could not skip this request'),
  markSeen: (jobId) => call(() => api.post(`/mechanics/jobs/${jobId}/seen`), 'Could not reach the server'),
  makeOffer: (jobId, amount, eta) => call(() => api.post(`/mechanics/jobs/${jobId}/bid`, { amount, eta }), 'Could not send your offer'),
  agreeChange: (jobId, at) => call(() => api.post(`/mechanics/jobs/${jobId}/agree-change`, { at }), 'Could not send your answer'),
  activeJob: () => call(() => api.get('/mechanics/active-job'), 'Could not load your job').then((d) => d.job),
  updateLocation: (lat, lng) => call(() => api.put('/mechanics/location', { lat, lng }), 'Could not update location'),
  setStatus: (jobId, status, extra = {}) => call(() => api.put(`/mechanics/jobs/${jobId}/status`, { status, ...extra }), 'Could not update the job'),
  setAvailability: (isAvailable) => call(() => api.put('/mechanics/availability', { isAvailable }), 'Could not change availability'),
  saveHours: (hours) => call(() => api.put('/mechanics/availability', hours), 'Could not save your hours'),
  getProfile: () => call(() => api.get('/mechanics/profile'), 'Could not load profile').then((d) => d.mechanic),
};

export const pkr = (n) => `PKR ${Math.round(Number(n) || 0).toLocaleString('en-PK')}`;
