// src/services/authService.js
import api from './apiService';

const login = async (email, password, role, code) => {
  try {
    const response = await api.post('/auth/login', {
      email: email.trim().toLowerCase(),
      password,
      role,
      code: code || undefined
    });

    // Handle both response formats (with data wrapper or direct)
    if (response.data.data) {
      return {
        token: response.data.data.token,
        user: response.data.data.user,
        message: response.data.message
      };
    }
    
    return {
      token: response.data.token,
      user: response.data.user,
      message: response.data.message || 'Login successful'
    };
  } catch (error) {
    const errorMessage = error.response?.data?.message || error.message || "Login failed. Please check your credentials and try again.";
    throw Object.assign(new Error(errorMessage), { twoFactorRequired: !!error.twoFactorRequired });
  }
};

/** Emails a one-time code; the answer is the same whether or not the account exists. */
const sendLoginCode = async (email) => {
  try {
    return (await api.post('/auth/login-code', { email })).data.message;
  } catch (error) {
    throw new Error(apiMessage(error, 'Could not send the code'));
  }
};

/** `code` is only for accounts with an authenticator app. */
const loginWithCode = async (email, emailCode, code) => {
  try {
    return (await api.post('/auth/login-code/verify', { email, emailCode, code: code || undefined })).data;
  } catch (error) {
    throw Object.assign(new Error(apiMessage(error, 'Login failed. Please try again.')), { twoFactorRequired: !!error.twoFactorRequired });
  }
};

const register = async (userData) => {
  try {
    // Normalize email
    const normalizedData = {
      ...userData,
      email: userData.email.trim().toLowerCase(),
      name: userData.name.trim(),
      phone: userData.phone.trim()
    };

    const response = await api.post('/auth/register', normalizedData);
    
    // Handle both response formats (with data wrapper or direct)
    if (response.data.data) {
      return {
        token: response.data.data.token,
        user: response.data.data.user,
        message: response.data.message
      };
    }
    
    return {
      token: response.data.token,
      user: response.data.user,
      message: response.data.message || 'Registration successful'
    };
  } catch (error) {
    // Handle validation errors
    const backendMessage = error.response?.data?.message;
    const backendErrors = error.response?.data?.errors;
    
    let errorMessage = backendMessage || error.message || "Registration failed. Please try again.";
    
    if (backendErrors && Array.isArray(backendErrors)) {
      const errorDetails = backendErrors.map(e => e.msg || e.message || e).join(', ');
      if (errorDetails) {
        errorMessage = errorDetails;
      }
    }
    
    throw new Error(errorMessage);
  }
};

// The caller clears the saved token straight away, so it is passed in for this last request.
const logout = async (token) => {
  try {
    await api.post('/auth/logout', {}, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
  } catch (error) {
    console.error('Logout error:', error);
  }
};

const getCurrentUser = async () => {
  try {
    const response = await api.get('/auth/me');
    return response.data;
  } catch (error) {
    console.error('Get current user error:', error);
    throw error;
  }
};

const refreshToken = async () => {
  try {
    const response = await api.post('/auth/refresh');
    return response.data.token;
  } catch (error) {
    console.error('Token refresh error:', error);
    throw error;
  }
};

const apiMessage = (error, fallback) => error.response?.data?.message || error.message || fallback;

const forgotPassword = async (email) => {
  try {
    const response = await api.post('/auth/forgot-password', { email });
    return response.data.message;
  } catch (error) {
    throw new Error(apiMessage(error, 'Could not send the code'));
  }
};

/** With the link: { token, password }. With the code: { email, code, password }. */
const resetPassword = async (data) => {
  try {
    const response = await api.post('/auth/reset-password', data);
    return response.data.message;
  } catch (error) {
    throw new Error(apiMessage(error, 'Could not reset your password'));
  }
};

const verifyEmail = async (token) => {
  try {
    const response = await api.post('/auth/verify-email', { token });
    return response.data.message;
  } catch (error) {
    throw new Error(apiMessage(error, 'Could not verify your email'));
  }
};

export const authService = {
  login,
  sendLoginCode,
  loginWithCode,
  register,
  logout,
  getCurrentUser,
  refreshToken,
  forgotPassword,
  resetPassword,
  verifyEmail,
};