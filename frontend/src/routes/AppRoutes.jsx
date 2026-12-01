import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { resolveRoleHomePath } from '../utils/formatters';
import ProtectedRoute from './ProtectedRoute';

import LoginPage from '../pages/auth/LoginPage';
import RegisterPage from '../pages/auth/RegisterPage';
import ForgotPasswordPage from '../pages/auth/ForgotPasswordPage';
import PublicTrackingPage from '../pages/auth/PublicTrackingPage';
import AdminPortal from '../pages/admin/AdminPortal';
import ManagerPortal from '../pages/manager/ManagerPortal';
import DriverPortal from '../pages/driver/DriverPortal';
import CustomerPortal from '../pages/customer/CustomerPortal';

function RootRedirect() {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={resolveRoleHomePath(user.role)} replace />;
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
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
  );
}

