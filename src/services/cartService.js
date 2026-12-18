// src/services/cartService.js
import api from './apiService';

const getCart = async () => {
  try {
    const response = await api.get('/cart');
    return response.data.cart;
  } catch (error) {
    console.error('Get cart error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to fetch cart");
  }
};

const addToCart = async (partId, quantity = 1) => {
  try {
    const response = await api.post('/cart/items', {
      partId,
      quantity
    });
    return response.data.cart;
  } catch (error) {
    console.error('Add to cart error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to add item to cart");
  }
};

const updateCartItem = async (partId, quantity) => {
  try {
    const response = await api.put(`/cart/items/${partId}`, {
      quantity
    });
    return response.data.cart;
  } catch (error) {
    console.error('Update cart item error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to update cart item");
  }
};

const removeFromCart = async (partId) => {
  try {
    const response = await api.delete(`/cart/items/${partId}`);
    return response.data.cart;
  } catch (error) {
    console.error('Remove from cart error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to remove item from cart");
  }
};

const clearCart = async () => {
  try {
    const response = await api.delete('/cart');
    return response.data.cart;
  } catch (error) {
    console.error('Clear cart error:', error.response?.data?.message || error.message);
    throw new Error(error.response?.data?.message || "Failed to clear cart");
  }
};

export const cartService = {
  getCart,
  addToCart,
  updateCartItem,
  removeFromCart,
  clearCart
};

