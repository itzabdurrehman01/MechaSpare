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

export const orderService = {
  createOrder,
  getOrders,
  getOrderById
};

