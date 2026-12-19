// src/routes/ProtectedRoute.js

import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import useAuth from '../hooks/useAuth';

// Where each role lands when it hits a page that isn't for it.
const HOME_BY_ROLE = {
    mechanic: '/mechanic/dashboard',
    admin: '/admin',
    customer: '/'
};

/**
 * allowedRoles lists who may see the routes inside.
 * Include `undefined` to make the routes public (signed-out visitors allowed).
 *
 * Mechanics only ever see the mechanic portal; a mechanic opening a public page
 * is sent back to their dashboard. Admins may browse the public site.
 */
const ProtectedRoute = ({ allowedRoles }) => {
    const { isAuthenticated, user } = useAuth();
    const location = useLocation();
    const role = isAuthenticated ? user?.role : undefined;
    const isPublic = allowedRoles.includes(undefined);

    if (isPublic) {
        if (role === 'mechanic' && !allowedRoles.includes('mechanic')) {
            return <Navigate to={HOME_BY_ROLE.mechanic} replace />;
        }
        return <Outlet />;
    }

    if (!isAuthenticated) {
        if (allowedRoles.length === 1 && allowedRoles[0] === 'admin') {
            return <Navigate to="/admin/login" replace />;
        }
        return <Navigate to={`/auth?redirect=${encodeURIComponent(location.pathname)}`} replace />;
    }

    if (!allowedRoles.includes(role)) {
        return <Navigate to={HOME_BY_ROLE[role] || '/'} replace />;
    }

    return <Outlet />;
};

export default ProtectedRoute;
