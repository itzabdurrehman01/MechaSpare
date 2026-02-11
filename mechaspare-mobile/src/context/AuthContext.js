import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';
import { authService } from '../services/authService';
import { apiService } from '../services/apiService';

const AuthContext = createContext();

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [token, setToken] = useState(null);

  useEffect(() => {
    checkAuthState();
  }, []);

  const checkAuthState = async () => {
    try {
      setLoading(true);
      
      // Try to get token from keychain
      const credentials = await Keychain.getInternetCredentials('mechaspare_token');
      
      if (credentials && credentials.password) {
        const token = credentials.password;
        setToken(token);
        
        // Set token in API service
        apiService.defaults.headers.common['Authorization'] = `Bearer ${token}`;
        
        // Get user data
        try {
          const userData = await authService.getCurrentUser();
          setUser(userData.user);
          setIsAuthenticated(true);
        } catch (error) {
          console.error('Failed to get user data:', error);
          await logout();
        }
      }
    } catch (error) {
      console.error('Auth check error:', error);
    } finally {
      setLoading(false);
    }
  };

  const login = async (email, password, role) => {
    try {
      setLoading(true);
      
      const response = await authService.login(email, password, role);
      const { token: newToken, user: userData } = response;
      
      // Store token in keychain
      await Keychain.setInternetCredentials(
        'mechaspare_token',
        userData.email,
        newToken
      );
      
      // Set token in API service
      apiService.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
      
      setToken(newToken);
      setUser(userData);
      setIsAuthenticated(true);
      
      return { success: true };
    } catch (error) {
      console.error('Login error:', error);
      return { 
        success: false, 
        error: error.message || 'Login failed' 
      };
    } finally {
      setLoading(false);
    }
  };

  const register = async (userData) => {
    try {
      setLoading(true);
      
      const response = await authService.register(userData);
      const { token: newToken, user: newUser } = response;
      
      // Store token in keychain
      await Keychain.setInternetCredentials(
        'mechaspare_token',
        newUser.email,
        newToken
      );
      
      // Set token in API service
      apiService.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
      
      setToken(newToken);
      setUser(newUser);
      setIsAuthenticated(true);
      
      return { success: true };
    } catch (error) {
      console.error('Registration error:', error);
      return { 
        success: false, 
        error: error.message || 'Registration failed' 
      };
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      // Clear keychain
      await Keychain.resetInternetCredentials('mechaspare_token');
      
      // Clear API token
      delete apiService.defaults.headers.common['Authorization'];
      
      // Clear state
      setToken(null);
      setUser(null);
      setIsAuthenticated(false);
      
      // Call logout API
      try {
        await authService.logout();
      } catch (error) {
        console.error('Logout API error:', error);
      }
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const updateUser = (updatedUser) => {
    setUser(updatedUser);
  };

  const refreshToken = async () => {
    try {
      const response = await authService.refreshToken();
      const newToken = response.token;
      
      // Update token in keychain
      await Keychain.setInternetCredentials(
        'mechaspare_token',
        user.email,
        newToken
      );
      
      // Update API service
      apiService.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;
      
      setToken(newToken);
      
      return { success: true };
    } catch (error) {
      console.error('Token refresh error:', error);
      await logout();
      return { success: false };
    }
  };

  const value = {
    user,
    isAuthenticated,
    loading,
    token,
    login,
    register,
    logout,
    updateUser,
    refreshToken,
    checkAuthState
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

