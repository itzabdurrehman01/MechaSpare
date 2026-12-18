// src/contexts/AuthContext.js

import React, { createContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      const userData = JSON.parse(localStorage.getItem('user'));
      setUser(userData);
      
      // Load cart on app start if authenticated
      import('../stores/cartStore').then(({ useCartStore }) => {
        useCartStore.getState().loadCart();
      }).catch(err => console.warn('Failed to load cart:', err));
    }
    setLoading(false);
  }, []);

  const login = async (email, password, role) => {
    try {
      const data = await authService.login(email, password, role);
      
      if (!data || !data.user || !data.token) {
        throw new Error('Invalid response from server');
      }
      
      setUser(data.user);
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      
      // Load cart after successful login
      try {
        const { useCartStore } = await import('../stores/cartStore');
        useCartStore.getState().loadCart();
      } catch (cartError) {
        console.warn('Failed to load cart after login:', cartError);
      }
      
      return data;
    } catch (error) {
      // Clear any partial state on error
      setUser(null);
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      throw error;
    }
  };

  const register = async (userData) => {
    try {
      // Validate required fields
      if (!userData.email || !userData.password || !userData.name || !userData.phone) {
        throw new Error('All fields are required');
      }

      const data = await authService.register(userData);
      
      if (!data || !data.user || !data.token) {
        throw new Error('Invalid response from server');
      }
      
      setUser(data.user);
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      return data;
    } catch (error) {
      // Clear any partial state on error
      setUser(null);
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      throw error;
    }
  };

  const logout = () => {
    authService.logout();
    setUser(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    // Don't leave the previous user's cart on screen.
    import('../stores/cartStore').then(({ useCartStore }) => useCartStore.getState().resetCart());
    import('../services/realtime').then(({ disconnectSocket }) => disconnectSocket());
  };

  const value = {
    user,
    isAuthenticated: !!user,
    loading,
    login,
    register,
    logout,
    // Merge server-confirmed profile changes into the signed-in user.
    updateUser: (changes) => {
      setUser((u) => {
        const next = { ...u, ...changes };
        localStorage.setItem('user', JSON.stringify(next));
        return next;
      });
    },
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};