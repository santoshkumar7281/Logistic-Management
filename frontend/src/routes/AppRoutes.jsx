import React from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import ProtectedRoute from './ProtectedRoute';
import { PageTransitionWrapper } from '../components/motion/AnimatedPrimitives';

import LandingPage from '../pages/landing/LandingPage';
import LoginPage from '../pages/auth/LoginPage';
import RegisterPage from '../pages/auth/RegisterPage';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage';
import PublicTrackingPage from '../pages/auth/PublicTrackingPage';
import AdminPortal from '../pages/admin/AdminPortal';
import ManagerPortal from '../pages/manager/ManagerPortal';
import DriverPortal from '../pages/driver/DriverPortal';
import CustomerPortal from '../pages/customer/CustomerPortal';

/**
 * Maps sub-paths inside role portals to one stable key so navigating between
 * `/admin/users` and `/admin/shipments` transitions only `<main>` cleanly
 * while transitions between `/`, `/login`, `/register`, and portals run a full
 * smooth route transition.
 */
function resolveRouteTransitionKey(pathname) {
  if (pathname.startsWith('/admin')) return 'portal-admin';
  if (pathname.startsWith('/manager')) return 'portal-manager';
  if (pathname.startsWith('/driver')) return 'portal-driver';
  if (pathname.startsWith('/customer')) return 'portal-customer';
  if (pathname.startsWith('/track')) return 'public-track';
  if (pathname === '/login') return 'auth-login';
  if (pathname === '/register') return 'auth-register';
  if (pathname === '/forgot-password') return 'auth-forgot';
  return 'landing';
}

export default function AppRoutes() {
  const location = useLocation();
  const routeGroupKey = resolveRouteTransitionKey(location.pathname);

  return (
    <div className="min-h-screen bg-[#040b18]">
      <AnimatePresence mode="wait" initial={false}>
        <PageTransitionWrapper key={routeGroupKey}>
          <Routes location={location}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/track" element={<PublicTrackingPage />} />
            <Route path="/track/:trackingNumber" element={<PublicTrackingPage />} />

            {/* Admin Protected Routes */}
            <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
              <Route path="/admin/*" element={<AdminPortal />} />
            </Route>

            {/* Manager Protected Routes */}
            <Route element={<ProtectedRoute allowedRoles={['MANAGER', 'ADMIN']} />}>
              <Route path="/manager/*" element={<ManagerPortal />} />
            </Route>

            {/* Driver Protected Routes */}
            <Route element={<ProtectedRoute allowedRoles={['DRIVER']} />}>
              <Route path="/driver/*" element={<DriverPortal />} />
            </Route>

            {/* Customer Protected Routes */}
            <Route element={<ProtectedRoute allowedRoles={['CUSTOMER']} />}>
              <Route path="/customer/*" element={<CustomerPortal />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </PageTransitionWrapper>
      </AnimatePresence>
    </div>
  );
}
