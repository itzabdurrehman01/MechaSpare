import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import Wheel3D from '../components/Home/Wheel3D';

// --- CUSTOMER & PUBLIC FACING PAGES ---
import HomePage from '../pages/HomePage';
const AuthPage = lazy(() => import('../pages/AuthPage'));
const RequestServicePage = lazy(() => import('../pages/RequestServicePage'));
const TrackingPage = lazy(() => import('../pages/TrackingPage'));
const ServiceHistoryPage = lazy(() => import('../pages/ServiceHistoryPage'));
const SettingsPage = lazy(() => import('../pages/SettingsPage'));
const SupportPage = lazy(() => import('../pages/SupportPage'));
const SparePartsPage = lazy(() => import('../pages/SparePartsPage'));
const ProductDetailPage = lazy(() => import('../pages/ProductDetailPage'));
const AboutPage = lazy(() => import('../pages/AboutPage'));
const CityPage = lazy(() => import('../pages/CityPage'));
const CityIndexPage = lazy(() => import('../pages/CityPage').then((m) => ({ default: m.CityIndexPage })));
const CareersPage = lazy(() => import('../pages/CareersPage'));
const ContactPage = lazy(() => import('../pages/ContactPage'));
const DownloadAppPage = lazy(() => import('../pages/DownloadAppPage'));
const PrivacyPolicyPage = lazy(() => import('../pages/PrivacyPolicyPage'));
const CookiePolicyPage = lazy(() => import('../pages/CookiePolicyPage'));
const TermsPage = lazy(() => import('../pages/TermsPage'));
const WishlistPage = lazy(() => import('../pages/WishlistPage'));
const CartPage = lazy(() => import('../pages/CartPage'));
const CheckoutPage = lazy(() => import('../pages/CheckoutPage'));
const DiagnosticsPage = lazy(() => import('../pages/DiagnosticsPage'));
const NotFoundPage = lazy(() => import('../pages/NotFoundPage'));
const AdminLayout = lazy(() => import('../components/Layout/AdminLayout'));
const AdminOverviewPage = lazy(() => import('../pages/admin/AdminOverviewPage'));
const AdminMechanicsPage = lazy(() => import('../pages/admin/AdminMechanicsPage'));
const AdminLivePage = lazy(() => import('../pages/admin/AdminLivePage'));
const AdminPeoplePage = lazy(() => import('../pages/admin/AdminPeoplePage'));
const AdminJobsPage = lazy(() => import('../pages/admin/AdminJobsPage'));
const AdminReturnsPage = lazy(() => import('../pages/admin/AdminReturnsPage'));
const AdminOrdersPage = lazy(() => import('../pages/admin/AdminOrdersPage'));
const AdminPartsPage = lazy(() => import('../components/Admin/AdminPartsPanel'));
const AdminPricesPage = lazy(() => import('../pages/admin/AdminPricesPage'));
const AdminPayoutsPage = lazy(() => import('../pages/admin/AdminPayoutsPage'));
const AdminErrorsPage = lazy(() => import('../pages/admin/AdminErrorsPage'));
const AdminSupportPage = lazy(() => import('../components/Admin/AdminSupportPanel'));
const AdminProblemsPage = lazy(() => import('../components/Admin/AdminTools').then((m) => ({ default: m.DisputesPanel })));
const AdminPromosPage = lazy(() => import('../components/Admin/AdminTools').then((m) => ({ default: m.PromosPanel })));
const AdminSettingsPage = lazy(() => import('../components/Admin/AdminTools').then((m) => ({ default: m.SettingsPanel })));
const AdminLoginPage = lazy(() => import('../pages/AdminLoginPage'));
const VerifyPhonePage = lazy(() => import('../pages/VerifyPhonePage'));
const SharePage = lazy(() => import('../pages/SharePage'));
const GaragePage = lazy(() => import('../pages/GaragePage'));
const PaymentResultPage = lazy(() => import('../pages/PaymentPages').then((m) => ({ default: m.PaymentResultPage })));
const TestPaymentPage = lazy(() => import('../pages/PaymentPages').then((m) => ({ default: m.TestPaymentPage })));
const ResetPasswordPage = lazy(() => import('../pages/AccountActionPages').then((m) => ({ default: m.ResetPasswordPage })));
const VerifyEmailPage = lazy(() => import('../pages/AccountActionPages').then((m) => ({ default: m.VerifyEmailPage })));

// --- MECHANIC PORTAL PAGES ---
const MechanicLayout = lazy(() => import('../components/Layout/MechanicLayout'));
const MechanicDashboardPage = lazy(() => import('../pages/mechanic/MechanicDashboardPage'));
const MechanicJobsPage = lazy(() => import('../pages/mechanic/MechanicJobsPage'));
const MechanicActiveJobPage = lazy(() => import('../pages/mechanic/MechanicActiveJobPage'));
const MechanicEarningsPage = lazy(() => import('../pages/mechanic/MechanicEarningsPage'));
const MechanicPayoutsPage = lazy(() => import('../pages/mechanic/MechanicPayoutsPage'));
const MechanicProfilePage = lazy(() => import('../pages/mechanic/MechanicProfilePage'));
const MechanicReviewsPage = lazy(() => import('../pages/mechanic/MechanicReviewsPage'));
const MechanicSupportPage = lazy(() => import('../pages/mechanic/MechanicSupportPage'));
const BecomeMechanicPage = lazy(() => import('../pages/BecomeMechanicPage'));
const MechanicOnboardingPage = lazy(() => import('../pages/mechanic/MechanicOnboardingPage'));

const AppRoutes = () => {
  return (
    <Suspense fallback={<div className="route-loading" role="status" aria-label="Loading"><div className="route-loading__wheel"><Wheel3D /></div></div>}>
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
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/car-mechanic" element={<CityIndexPage />} />
        <Route path="/car-mechanic/:city" element={<CityPage />} />
        <Route path="/support" element={<SupportPage />} />
        <Route path="/become-a-mechanic" element={<BecomeMechanicPage />} />
        <Route path="/careers" element={<CareersPage />} />
        <Route path="/download-app" element={<DownloadAppPage />} />
        <Route path="/privacy" element={<PrivacyPolicyPage />} />
        <Route path="/terms" element={<TermsPage />} />
        <Route path="/cookie-policy" element={<CookiePolicyPage />} />
        <Route path="/smart-diagnostics" element={<DiagnosticsPage />} />
        <Route path="/spare-parts" element={<SparePartsPage />} />
        <Route path="/spare-parts/:partId" element={<ProductDetailPage />} />

        {/* Customer-Only Protected Routes (requires login as a customer) */}
        <Route element={<ProtectedRoute allowedRoles={['customer']} />}>
          <Route path="/garage" element={<GaragePage />} />
          <Route path="/request-service" element={<RequestServicePage />} />
          <Route path="/track/:serviceId" element={<TrackingPage />} />
          <Route path="/history" element={<ServiceHistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/profile/wishlist" element={<WishlistPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
        </Route>
      </Route>

      {/* Any signed-in person */}
      <Route element={<ProtectedRoute allowedRoles={['customer', 'mechanic', 'admin']} />}>
        <Route path="/verify-phone" element={<VerifyPhonePage />} />
        <Route path="/payment/result/:id" element={<PaymentResultPage />} />
        <Route path="/payment/test/:id" element={<TestPaymentPage />} />
      </Route>

      {/* === ADMIN (role 'admin' only) === */}
      <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminOverviewPage />} />
          <Route path="mechanics" element={<AdminMechanicsPage />} />
          <Route path="live" element={<AdminLivePage />} />
          <Route path="people" element={<AdminPeoplePage />} />
          <Route path="jobs" element={<AdminJobsPage />} />
          <Route path="orders" element={<AdminOrdersPage />} />
          <Route path="returns" element={<AdminReturnsPage />} />
          <Route path="parts" element={<AdminPartsPage />} />
          <Route path="problems" element={<AdminProblemsPage />} />
          <Route path="support" element={<AdminSupportPage />} />
          <Route path="promos" element={<AdminPromosPage />} />
          <Route path="prices" element={<AdminPricesPage />} />
          <Route path="payouts" element={<AdminPayoutsPage />} />
          <Route path="errors" element={<AdminErrorsPage />} />
          <Route path="settings" element={<AdminSettingsPage />} />
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Route>
      </Route>

      {/* Links from account emails; open to everyone */}
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/share/:token" element={<SharePage />} />

      {/* Fallback 404 Route */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
    </Suspense>
  );
};

export default AppRoutes;