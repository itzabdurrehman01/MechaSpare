import axios from 'axios';

const api = axios.create({
  baseURL: process.env.REACT_APP_API_BASE_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000, // 30 seconds timeout
});

// Interceptor to add the auth token to every request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    console.error('Request error:', error);
    return Promise.reject(error);
  }
);

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => {
    // Return successful responses as-is
    return response;
  },
  async (error) => {
    // A failed download carries its message as a file; turn it back into JSON.
    if (typeof Blob !== 'undefined' && error.response?.data instanceof Blob) {
      try { error.response.data = JSON.parse(await error.response.data.text()); } catch { error.response.data = null; }
    }
    // Handle network errors
    if (!error.response) {
      if (error.code === 'ECONNABORTED' || error.message.includes('timeout')) {
        console.error('Request timeout:', error);
        return Promise.reject(new Error('Request timeout. Please check your connection and try again.'));
      }
      if (error.message === 'Network Error') {
        console.error('Network error:', error);
        return Promise.reject(new Error('Network error. Please check your internet connection.'));
      }
      console.error('Unknown error:', error);
      return Promise.reject(new Error('Unable to connect to server. Please try again later.'));
    }

    // Handle HTTP errors
    const { status, data } = error.response;
    
    // Handle authentication errors
    if (status === 401) {
      // Clear token and redirect to login
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      // A wrong password on a sign-in form is not an expired session: let the
      // form show the message. Otherwise send them to log in (unless already there).
      const isLoginCall = /\/auth\/login/.test(error.config?.url || '');
      const onSignInPage = /^\/(auth|admin\/login)/.test(window.location.pathname);
      if (!isLoginCall && !onSignInPage) {
        window.location.href = '/auth?redirect=' + encodeURIComponent(window.location.pathname);
      }
      return Promise.reject(Object.assign(new Error(data?.message || 'Session expired. Please login again.'), { twoFactorRequired: !!data?.twoFactorRequired }));
    }

    // Handle forbidden errors
    if (status === 403) {
      return Promise.reject(new Error(data?.message || 'You do not have permission to perform this action.'));
    }

    // Handle not found errors
    if (status === 404) {
      return Promise.reject(new Error(data?.message || 'Resource not found.'));
    }

    // Handle validation errors
    if (status === 400) {
      const message = data?.message || 'Invalid request. Please check your input.';
      const errors = data?.errors;
      if (errors && Array.isArray(errors)) {
        const errorMessages = errors.map(e => e.msg || e.message || e).join(', ');
        return Promise.reject(new Error(errorMessages || message));
      }
      return Promise.reject(new Error(message));
    }

    // Handle rate limiting
    if (status === 429) {
      return Promise.reject(new Error(data?.message || 'Too many requests. Please try again later.'));
    }

    // Handle server errors
    if (status >= 500) {
      return Promise.reject(new Error(data?.message || 'Server error. Please try again later.'));
    }

    // Handle other errors
    const errorMessage = data?.message || data?.error || `Error: ${status}`;
    return Promise.reject(new Error(errorMessage));
  }
);

export default api;