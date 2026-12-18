import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';

// --- CUSTOMER & PUBLIC FACING PAGES ---
import HomePage from '../pages/HomePage';
import AuthPage from '../pages/AuthPage';
import RequestServicePage from '../pages/RequestServicePage';
import TrackingPage from '../pages/TrackingPage';
import ServiceHistoryPage from '../pages/ServiceHistoryPage';
import SettingsPage from '../pages/SettingsPage';
import SupportPage from '../pages/SupportPage';
import SparePartsPage from '../pages/SparePartsPage';
import ProductDetailPage from '../pages/ProductDetailPage';
import AboutPage from '../pages/AboutPage';
import CareersPage from '../pages/CareersPage';
import ContactPage from '../pages/ContactPage';
import DownloadAppPage from '../pages/DownloadAppPage';
import PrivacyPolicyPage from '../pages/PrivacyPolicyPage';
import TermsPage from '../pages/TermsPage';
import WishlistPage from '../pages/WishlistPage';
import CartPage from '../pages/CartPage';
import CheckoutPage from '../pages/CheckoutPage';
import DiagnosticsPage from '../pages/DiagnosticsPage';
import NotFoundPage from '../pages/NotFoundPage';
import AdminDashboard from '../pages/admin/AdminDashboard';
import { ResetPasswordPage, VerifyEmailPage } from '../pages/AccountActionPages';

// --- MECHANIC PORTAL PAGES ---
import MechanicLayout from '../components/Layout/MechanicLayout';
import MechanicDashboardPage from '../pages/mechanic/MechanicDashboardPage';
import MechanicJobsPage from '../pages/mechanic/MechanicJobsPage';
import MechanicActiveJobPage from '../pages/mechanic/MechanicActiveJobPage';
import MechanicEarningsPage from '../pages/mechanic/MechanicEarningsPage';
import MechanicPayoutsPage from '../pages/mechanic/MechanicPayoutsPage';
import MechanicProfilePage from '../pages/mechanic/MechanicProfilePage';
import MechanicReviewsPage from '../pages/mechanic/MechanicReviewsPage';
import MechanicSupportPage from '../pages/mechanic/MechanicSupportPage';
import MechanicOnboardingPage from '../pages/mechanic/MechanicOnboardingPage';

const AppRoutes = () => {
  return (
    <Routes>
      {/* 
        ================================================================
        === MECHANIC PORTAL (Strictly for users with 'mechanic' role) ===
        ================================================================
        This is a nested route structure. If the user has the 'mechanic' role,
        these routes are accessible. Otherwise, they are redirected by ProtectedRoute.
        All these routes will be rendered inside the <MechanicLayout />, which provides the sidebar.
      */}
      <Route element={<ProtectedRoute allowedRoles={['mechanic']} />}>
        <Route path="/mechanic" element={<MechanicLayout />}>
          {/* This makes `/mechanic` automatically redirect to `/mechanic/dashboard` */}
          <Route index element={<Navigate to="dashboard" replace />} /> 
          <Route path="onboarding" element={<MechanicOnboardingPage />} />
          <Route path="dashboard" element={<MechanicDashboardPage />} />
          <Route path="jobs" element={<MechanicJobsPage />} />
          <Route path="job/:jobId" element={<MechanicActiveJobPage />} />
          <Route path="earnings" element={<MechanicEarningsPage />} />
          <Route path="payouts" element={<MechanicPayoutsPage />} />
          <Route path="profile" element={<MechanicProfilePage />} />
          <Route path="reviews" element={<MechanicReviewsPage />} />
          <Route path="support" element={<MechanicSupportPage />} />
        </Route>
      </Route>

      {/* 
        ================================================================
        === CUSTOMER & PUBLIC SITE (Strictly for 'customer' or unauthenticated users) ===
        ================================================================
        This route group prevents logged-in mechanics from ever seeing the public site.
        If a mechanic tries to access these, ProtectedRoute redirects them to their dashboard.
      */}
      <Route element={<ProtectedRoute allowedRoles={['customer', undefined]} />}>
        {/* Publicly Accessible Routes */}
        <Route path="/" element={<HomePage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/support" element={<SupportPage />} />
        <Route path="/careers" element={<CareersPage />} />
        <Route path="/download-app" element={<DownloadAppPage />} />
        <Route path="/privacy" element={<PrivacyPolicyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/cookie-policy" element={<PrivacyPolicyPage />} />
        <Route path="/smart-diagnostics" element={<DiagnosticsPage />} />
        <Route path="/spare-parts" element={<SparePartsPage />} />
        <Route path="/spare-parts/:partId" element={<ProductDetailPage />} />

        {/* Customer-Only Protected Routes (requires login as a customer) */}
        <Route element={<ProtectedRoute allowedRoles={['customer']} />}>
          <Route path="/request-service" element={<RequestServicePage />} />
          <Route path="/track/:serviceId" element={<TrackingPage />} />
          <Route path="/history" element={<ServiceHistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/profile/wishlist" element={<WishlistPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
        </Route>
      </Route>

      {/* === ADMIN (role 'admin' only) === */}
      <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
        <Route path="/admin" element={<AdminDashboard />} />
      </Route>

      {/* Links from account emails; open to everyone */}
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />

      {/* Fallback 404 Route */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
};

export default AppRoutes;