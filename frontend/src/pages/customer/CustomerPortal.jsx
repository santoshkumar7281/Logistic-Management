import React from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import {
  CreditCard,
  LayoutDashboard,
  MapPin,
  MessageSquareWarning,
  Package,
  Plus,
  PlusCircle,
  Search,
  User,
} from 'lucide-react';
import DashboardShellLayout from '../../layouts/DashboardShellLayout';
import { useAuth } from '../../context/AuthContext';
import {
  CustomerAddressesView,
  CustomerCreateShipmentView,
  CustomerOverviewView,
  CustomerPaymentsView,
  CustomerProfileView,
  CustomerShipmentsView,
  CustomerSupportView,
  CustomerTrackingView,
} from './CustomerViews';

export const CUSTOMER_NAV_ITEMS = [
  { to: '/customer', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/customer/create', label: 'Create Shipment', icon: PlusCircle },
  { to: '/customer/track', label: 'Track Shipment', icon: Search },
  { to: '/customer/shipments', label: 'My Shipments', icon: Package },
  { to: '/customer/payments', label: 'Payments', icon: CreditCard },
  { to: '/customer/addresses', label: 'Addresses', icon: MapPin },
  { to: '/customer/support', label: 'Complaints & Reviews', icon: MessageSquareWarning },
  { to: '/customer/profile', label: 'Profile', icon: User },
];

export default function CustomerPortal() {
  const { user } = useAuth();
  const { pathname } = useLocation();

  const titles = {
    '/customer': ['Customer Dashboard', `Welcome back, ${user?.fullName || 'Customer'}`],
    '/customer/create': ['Create Shipment', 'Instant volumetric pricing, Razorpay Checkout, and AI ETA'],
    '/customer/track': ['Live Shipment Tracking', 'Real-time timeline and GPS delivery map'],
    '/customer/shipments': ['My Shipments', 'History, official PDF receipts, and cancellations'],
    '/customer/payments': ['Payment & Refund History', 'Razorpay transactions, COD status, and instant online retry'],
    '/customer/addresses': ['Saved Address Book', 'Manage pickup and delivery GPS coordinates'],
    '/customer/support': ['Support & Delivery Feedback', 'Track complaints and rate completed deliveries'],
    '/customer/profile': ['Profile & Security', 'Manage contact info and account password'],
  };

  const [title, subtitle] = titles[pathname] || titles['/customer'];

  return (
    <DashboardShellLayout
      roleLabel="Customer Portal"
      navItems={CUSTOMER_NAV_ITEMS}
      pageTitle={title}
      pageSubtitle={subtitle}
      headerAction={
        <Link to="/customer/create" className="btn-primary py-2 px-3.5 text-xs">
          <Plus className="h-4 w-4" /> Create Shipment
        </Link>
      }
    >
      <Routes>
        <Route index element={<CustomerOverviewView />} />
        <Route path="create" element={<CustomerCreateShipmentView />} />
        <Route path="track" element={<CustomerTrackingView />} />
        <Route path="shipments" element={<CustomerShipmentsView />} />
        <Route path="payments" element={<CustomerPaymentsView />} />
        <Route path="addresses" element={<CustomerAddressesView />} />
        <Route path="support" element={<CustomerSupportView />} />
        <Route path="profile" element={<CustomerProfileView />} />
        <Route path="*" element={<Navigate to="/customer" replace />} />
      </Routes>
    </DashboardShellLayout>
  );
}
