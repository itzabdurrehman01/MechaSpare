// src/services/authService.js

const login = async (email, password, role) => {
  console.log(`AUTH SERVICE: Attempting login as [${role}] with email:`, email);

  await new Promise(resolve => setTimeout(resolve, 500));
  
  // Check for MECHANIC credentials
  if (role === 'mechanic' && email.toLowerCase() === "mechanic@example.com" && password === "password123") {
    console.log('AUTH SERVICE: Mock MECHANIC login successful!');
    return {
      token: "fake-mechanic-jwt-token",
      user: { id: 101, name: "Zain Ahmed", email: "mechanic@example.com", role: "mechanic" },
    };
  }
  
  // Check for CUSTOMER credentials
  if (role === 'customer' && email.toLowerCase() === "user@example.com" && password === "password123") {
    console.log('AUTH SERVICE: Mock CUSTOMER login successful!');
    return {
      token: "fake-customer-jwt-token",
      user: { id: 1, name: "Muhammad Abdur Rehman", email: "user@example.com", role: "customer" },
    };
  }

  console.error('AUTH SERVICE: Mock login failed: Invalid credentials for the selected role.');
  throw new Error("Invalid credentials. Please check your email and password.");
};

const register = async (userData) => {
  console.log('Registering user with role:', userData.role);
  await new Promise(resolve => setTimeout(resolve, 500));
  return {
    token: "new-fake-jwt-token",
    user: { id: Date.now(), name: userData.name, email: userData.email, role: userData.role },
  };
};

const logout = () => {
  console.log('Logout function called in authService.');
};

export const authService = {
  login,
  register,
  logout,
};