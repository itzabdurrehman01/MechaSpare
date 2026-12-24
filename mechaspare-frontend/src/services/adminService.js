import api from './apiService';

const message = (error, fallback) => error.response?.data?.message || error.message || fallback;

const call = async (request, pick, fallback) => {
  try {
    const response = await request();
    return pick ? pick(response.data) : response.data;
  } catch (error) {
    throw new Error(message(error, fallback));
  }
};

export const adminService = {
  getDashboardStats: () =>
    call(() => api.get('/admin/dashboard/stats'), null, 'Failed to load dashboard stats'),
  getMechanics: ({ status, page = 1, limit = 20 } = {}) =>
    call(() => api.get('/admin/mechanics', { params: { status, page, limit } }), null, 'Failed to load mechanics'),
  getUnfinishedApplications: () =>
    call(() => api.get('/admin/mechanics/unfinished'), (d) => d.applications, 'Failed to load unfinished applications'),
  verifyMechanic: (mechanicId, status, reason) =>
    call(() => api.put(`/admin/mechanics/${mechanicId}/verify`, { status, reason }), (d) => d.mechanic, 'Failed to update mechanic'),
  getServiceRequests: ({ status, search, page = 1, limit = 8 } = {}) =>
    call(() => api.get('/admin/service-requests', { params: { status, search: search || undefined, page, limit } }), null, 'Failed to load service requests'),
  getOrders: ({ status, page = 1, limit = 8 } = {}) =>
    call(() => api.get('/admin/orders', { params: { status, page, limit } }), null, 'Failed to load orders'),
  updateOrderStatus: (orderId, status) =>
    call(() => api.put(`/admin/orders/${orderId}/status`, { status }), (d) => d.order, 'Failed to update order'),

  checkTransfer: (orderId, received) =>
    call(() => api.put(`/admin/orders/${orderId}/transfer`, { received }), (d) => d.order, 'Failed to update the payment'),

  getParts: ({ status, search, page = 1, limit = 50 } = {}) =>
    call(() => api.get('/admin/spare-parts', { params: { status, search: search || undefined, page, limit } }), null, 'Failed to load parts'),

  updatePart: (partId, changes) =>
    call(() => api.patch(`/admin/spare-parts/${partId}`, changes), (d) => d.sparePart, 'Could not save the part'),
  createPart: (part) =>
    call(() => api.post('/spare-parts', part), (d) => d.sparePart, 'Could not add the part'),

  uploadPartImage: (partId, file) => {
    const form = new FormData();
    form.append('image', file);
    return call(() => api.post(`/spare-parts/${partId}/images`, form, { headers: { 'Content-Type': 'multipart/form-data' } }), (d) => d.images, 'Upload failed');
  },

  deletePartImage: (partId, imageId) =>
    call(() => api.delete(`/spare-parts/${partId}/images/${imageId}`), (d) => d.images, 'Could not remove the photo')
};
