import React from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import {
  BarChart3,
  CreditCard,
  LayoutDashboard,
  MessageSquareWarning,
  Package,
  Radar,
  Route as RouteIcon,
  UserCheck,
} from 'lucide-react';
import DashboardShellLayout from '../../layouts/DashboardShellLayout';
import ManagerOverviewView from './ManagerOverviewView';
import { ManagerAssignmentView, ManagerShipmentsView } from './ManagerDispatchViews';
import { ManagerLiveTrackingView, ManagerRoutesView } from './ManagerRouteAndLiveViews';
import { AdminComplaintsView, AdminReportsView } from '../admin/AdminSystemViews';
import PaymentsMonitorView from '../admin/PaymentsMonitorView';
import { managerApi } from '../../services/domainServices';

export const MANAGER_NAV_ITEMS = [
  { to: '/manager', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/manager/shipments', label: 'Shipments', icon: Package },
  { to: '/manager/assignments', label: 'Driver Assignment', icon: UserCheck },
  { to: '/manager/routes', label: 'Route Management', icon: RouteIcon },
  { to: '/manager/live-tracking', label: 'Live Tracking', icon: Radar },
  { to: '/manager/payments', label: 'Payments & Refunds', icon: CreditCard },
  { to: '/manager/complaints', label: 'Customer Support', icon: MessageSquareWarning },
  { to: '/manager/reports', label: 'Reports', icon: BarChart3 },
];

const TITLES = {
  '/manager': ['Manager Dashboard', 'Operations, deliveries, and live fleet dispatch'],
  '/manager/shipments': ['Shipment Operations', 'Create, verify, price, and manage shipment statuses'],
  '/manager/assignments': ['Smart Driver Assignment', 'AI suitability scoring and conflict-free dispatch'],
  '/manager/routes': ['Route Optimization', 'Generate 2-Opt multi-stop routes and compare travel savings'],
  '/manager/live-tracking': ['Live Fleet Monitoring', 'Real-time driver GPS telemetry and AI delay detection'],
  '/manager/payments': ['Payment Transactions & Refunds', 'Monitor Razorpay payments, COD collections, and refunds'],
  '/manager/complaints': ['Customer Support & Issues', 'Respond to complaints, cancellations, and returns'],
  '/manager/reports': ['Operational Reports', 'Driver SLA performance and delivery completion analytics'],
};

export default function ManagerPortal() {
  const { pathname } = useLocation();
  const [title, subtitle] = TITLES[pathname] || TITLES['/manager'];

  return (
    <DashboardShellLayout
      roleLabel="Operations Manager"
      navItems={MANAGER_NAV_ITEMS}
      pageTitle={title}
      pageSubtitle={subtitle}
    >
      <Routes>
        <Route index element={<ManagerOverviewView />} />
        <Route path="shipments" element={<ManagerShipmentsView />} />
        <Route path="assignments" element={<ManagerAssignmentView />} />
        <Route path="routes" element={<ManagerRoutesView />} />
        <Route path="live-tracking" element={<ManagerLiveTrackingView />} />
        <Route path="payments" element={<PaymentsMonitorView />} />
        <Route path="complaints" element={<AdminComplaintsView apiSource={managerApi} />} />
        <Route path="reports" element={<AdminReportsView />} />
        <Route path="*" element={<Navigate to="/manager" replace />} />
      </Routes>
    </DashboardShellLayout>
  );
}
