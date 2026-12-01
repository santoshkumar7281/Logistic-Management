import React from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Car,
  CreditCard,
  LayoutDashboard,
  MapPin,
  MessageSquareWarning,
  Package,
  Settings,
  ShieldAlert,
  Truck,
  Users,
} from 'lucide-react';
import DashboardShellLayout from '../../layouts/DashboardShellLayout';
import AdminOverviewView from './AdminOverviewView';
import AdminUsersView from './AdminUsersView';
import { AdminDriversView, AdminVehiclesView } from './AdminFleetViews';
import PaymentsMonitorView from './PaymentsMonitorView';
import {
  AdminAuditLogsView,
  AdminComplaintsView,
  AdminReportsView,
  AdminServiceAreasView,
  AdminSettingsView,
  AdminShipmentsView,
} from './AdminSystemViews';

export const ADMIN_NAV_ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/users', label: 'User Management', icon: Users },
  { to: '/admin/drivers', label: 'Drivers', icon: Truck },
  { to: '/admin/vehicles', label: 'Vehicles', icon: Car },
  { to: '/admin/shipments', label: 'Shipments', icon: Package },
  { to: '/admin/payments', label: 'Payments & Refunds', icon: CreditCard },
  { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
  { to: '/admin/service-areas', label: 'Service Areas', icon: MapPin },
  { to: '/admin/complaints', label: 'Complaints', icon: MessageSquareWarning },
  { to: '/admin/audit-logs', label: 'Audit Logs', icon: ShieldAlert },
  { to: '/admin/settings', label: 'Settings & Rates', icon: Settings },
];

const TITLES = {
  '/admin': ['Admin Dashboard', 'System overview and executive performance insights'],
  '/admin/users': ['User Management', 'Manage managers, drivers, and customer accounts'],
  '/admin/drivers': ['Driver Fleet Management', 'Verify licenses, monitor ratings, and link vehicles'],
  '/admin/vehicles': ['Vehicle Registry', 'Manage cargo capacity, models, and maintenance status'],
  '/admin/shipments': ['Global Shipments', 'Track, filter, and review cancellation requests'],
  '/admin/payments': ['Payments & Refund Ledger', 'Monitor Razorpay transactions, COD settlements, and refunds'],
  '/admin/reports': ['Analytics & Reports', 'Revenue, delivery performance, and CSV/PDF exports'],
  '/admin/service-areas': ['Serviceable Postal Zones', 'Manage active delivery cities and PIN codes'],
  '/admin/complaints': ['Customer Complaints', 'Review and resolve escalated support issues'],
  '/admin/audit-logs': ['Security & Governance Audit Logs', 'Immutable log of sensitive platform actions'],
  '/admin/settings': ['Shipping Rates & System Settings', 'Configure base fees, per-km/kg rates, and multipliers'],
};

export default function AdminPortal() {
  const { pathname } = useLocation();
  const [title, subtitle] = TITLES[pathname] || TITLES['/admin'];

  return (
    <DashboardShellLayout
      roleLabel="System Administrator"
      navItems={ADMIN_NAV_ITEMS}
      pageTitle={title}
      pageSubtitle={subtitle}
    >
      <Routes>
        <Route index element={<AdminOverviewView />} />
        <Route path="users" element={<AdminUsersView />} />
        <Route path="drivers" element={<AdminDriversView />} />
        <Route path="vehicles" element={<AdminVehiclesView />} />
        <Route path="shipments" element={<AdminShipmentsView />} />
        <Route path="payments" element={<PaymentsMonitorView />} />
        <Route path="reports" element={<AdminReportsView />} />
        <Route path="service-areas" element={<AdminServiceAreasView />} />
        <Route path="complaints" element={<AdminComplaintsView />} />
        <Route path="audit-logs" element={<AdminAuditLogsView />} />
        <Route path="settings" element={<AdminSettingsView />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </DashboardShellLayout>
  );
}
