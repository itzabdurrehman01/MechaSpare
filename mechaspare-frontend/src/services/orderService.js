// src/services/orderService.js
import api from './apiService';

const createOrder = async (orderData) => {
  try {
    const response = await api.post('/orders', orderData);
    return response.data.order;
  } catch (error) {
    const backendMessage = error.response?.data?.message;
    const backendErrors = error.response?.data?.errors;
    
    let errorMessage = backendMessage || error.message || "Failed to create order";
    
    if (backendErrors && Array.isArray(backendErrors)) {
      const errorDetails = backendErrors.map(e => e.msg || e.message || e).join(', ');
      if (errorDetails) {
        errorMessage = errorDetails;
      }
    }
    
    throw new Error(errorMessage);
  }
};

const getOrders = async () => {
  try {
    const response = await api.get('/orders');
    return response.data.orders || [];
  } catch (error) {
    console.error('Get orders error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to fetch orders");
  }
};

const getOrderById = async (orderId) => {
  try {
    const response = await api.get(`/orders/${orderId}`);
    return response.data.order;
  } catch (error) {
    console.error('Get order error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to fetch order");
  }
};

const failed = (e, fallback) => new Error(e.response?.data?.errors?.[0]?.msg || e.response?.data?.message || fallback);

/** The shop's accounts for paying by transfer; empty when that's off. */
const transferAccounts = async () => (await api.get('/orders/transfer-accounts')).data.accounts || [];

const sendTransfer = async (orderId, reference) => {
  try { return (await api.post(`/orders/${orderId}/transfer`, { reference })).data.order; } catch (e) { throw failed(e, 'Could not save the transaction ID'); }
};

/** The parts are here: send the mechanic booked at checkout. */
const startFitting = async (orderId) => {
  try { return (await api.post(`/orders/${orderId}/fitting`, {})).data.serviceRequest; } catch (e) { throw e.response ? failed(e, 'Could not send your mechanic') : e; }
};

const askReturn = async (body) => {
  try { return (await api.post('/returns', body)).data.return; } catch (e) { throw failed(e, 'Could not send your return'); }
};
const cancelReturn = async (id) => {
  try { return (await api.put(`/returns/${id}/cancel`)).data.return; } catch (e) { throw failed(e, 'Could not cancel the return'); }
};

export const orderService = {
  askReturn,
  cancelReturn,
  startFitting,
  transferAccounts,
  sendTransfer,
  createOrder,
  getOrders,
  getOrderById
};

