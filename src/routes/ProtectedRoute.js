// src/routes/ProtectedRoute.js

import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import useAuth from '../hooks/useAuth';

const ProtectedRoute = ({ allowedRoles }) => {
    const { isAuthenticated, user } = useAuth();
    
    // --- THIS IS THE CORE FIREWALL LOGIC ---

    // Case 1: The route is for mechanics ONLY.
    if (allowedRoles.includes('mechanic') && !allowedRoles.includes('customer')) {
        // If the user is not authenticated, send them to the login page.
        if (!isAuthenticated) {
            return <Navigate to="/auth" replace />;
        }
        // If they are authenticated but are NOT a mechanic, block them by sending to the homepage.
        if (user?.role !== 'mechanic') {
            return <Navigate to="/" replace />;
        }
        // If they are an authenticated mechanic, allow access.
        return <Outlet />;
    }

    // Case 2: The route is for customers or the public.
    if (allowedRoles.includes('customer')) {
        // If a logged-in MECHANIC tries to access a customer/public page,
        // force them back to their dashboard.
        if (isAuthenticated && user?.role === 'mechanic') {
            return <Navigate to="/mechanic/dashboard" replace />;
        }
        // If the route is for CUSTOMERS ONLY and the user is unauthenticated, send to login.
        if (!allowedRoles.includes(undefined) && !isAuthenticated) {
            return <Navigate to="/auth" replace />;
        }
        // Otherwise (public page, or authenticated customer), allow access.
        return <Outlet />;
    }

    // Default case (should not be reached with our current setup)
    return <Outlet />;
};

export default ProtectedRoute;