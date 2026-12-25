// src/contexts/AuthContext.js

import { stopSharing } from '../native';
import React, { createContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';
import { syncLanguage } from '../services/accountService';
import { useLanguageStore } from '../i18n';

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const lang = useLanguageStore((s) => s.lang);
  const userId = user?.id || user?._id;

  useEffect(() => { syncLanguage(userId, lang); }, [userId, lang]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      const userData = JSON.parse(localStorage.getItem('user'));
      setUser(userData);
      
      // Load cart on app start if authenticated
      import('../stores/cartStore').then(({ useCartStore }) => {
        useCartStore.getState().loadCart();
      }).catch(err => console.warn('Failed to load cart:', err));
      // Keep this device's notifications linked to the signed-in person.
      import('../services/notifications').then((n) => n.resyncNotifications()).catch(() => {});
      // Refresh the saved profile (e.g. phone confirmed on another device).
      authService.getCurrentUser().then((data) => {
        if (!data?.user) return;
        setUser((u) => {
          const next = { ...u, ...data.user };
          localStorage.setItem('user', JSON.stringify(next));
          return next;
        });
      }).catch(() => {});
    }
    setLoading(false);
  }, []);

  // ask: the request that signs them in, with a password or an emailed code.
  const signIn = async (ask) => {
    try {
      const data = await ask();
      
      if (!data || !data.user || !data.token) {
        throw new Error('Invalid response from server');
      }
      
      setUser(data.user);
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      
      import('../services/notifications').then((n) => n.resyncNotifications()).catch(() => {});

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

  const login = (...details) => signIn(() => authService.login(...details));
  const loginWithCode = (...details) => signIn(() => authService.loginWithCode(...details));

  const register = async (userData) => {
    try {
      // Validate required fields
      if (!userData.email || !userData.password || !userData.name || !userData.phone) {
        throw new Error('All fields are required');
      }

      const data = await authService.register({ ...userData, language: lang });
      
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
    // Stop this person's notifications on this device before the token goes.
    const token = localStorage.getItem('token');
    import('../services/notifications').then((n) => n.forgetThisDevice(token)).catch(() => {});
    authService.logout(token);
    stopSharing();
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
    loginWithCode,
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