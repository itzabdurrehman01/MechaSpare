import apiService from './apiService';

export const authService = {
  login: async (email, password, role) => {
    const response = await apiService.post('/auth/login', {
      email,
      password,
      role
    });
    return response.data;
  },

  register: async (userData) => {
    const response = await apiService.post('/auth/register', userData);
    return response.data;
  },

  logout: async () => {
    const response = await apiService.post('/auth/logout');
    return response.data;
  },

  getCurrentUser: async () => {
    const response = await apiService.get('/auth/me');
    return response.data;
  },

  refreshToken: async () => {
    const response = await apiService.post('/auth/refresh');
    return response.data;
  },

  updateProfile: async (profileData) => {
    const response = await apiService.put('/users/profile', profileData);
    return response.data;
  },

  updateLocation: async (locationData) => {
    const response = await apiService.put('/users/location', locationData);
    return response.data;
  },

  uploadAvatar: async (avatarUrl) => {
    const response = await apiService.post('/users/upload-avatar', {
      avatarUrl
    });
    return response.data;
  }
};

