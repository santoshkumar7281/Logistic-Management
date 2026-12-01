import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import AdminOverviewView from '../pages/admin/AdminOverviewView';
import CustomerPortal from '../pages/customer/CustomerPortal';
import { DriverHomeView } from '../pages/driver/DriverViews';
import * as domainServices from '../services/domainServices';

vi.mock('../hooks/useRealtimeSocket', () => ({
  useRealtimeSocket: () => ({ connected: true }),
}));

vi.mock('../components/LiveMap', () => ({
  default: () => <div data-testid="mock-leaflet-map">Leaflet Map Rendered</div>,
}));

describe('Four-Role Dashboard Views Integration', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders AdminOverviewView with live backend KPIs and activities', async () => {
    vi.spyOn(domainServices.adminApi, 'getDashboard').mockResolvedValue({
      totalShipments: 26,
      totalCustomers: 11,
      totalManagers: 3,
      totalDrivers: 8,
      activeDrivers: 6,
      pendingShipments: 6,
      inTransitShipments: 7,
      deliveredShipments: 10,
      failedDeliveries: 1,
      totalRevenue: 14520.5,
      monthlyAnalytics: [{ month: 'Nov 2026', shipments: 16, delivered: 10, revenue: 8400 }],
      statusDistribution: [{ status: 'DELIVERED', count: 10, percentage: 38.5 }],
      recentActivities: [
        {
          id: 1,
          trackingNumber: 'LT100312',
          status: 'IN_TRANSIT',
          message: 'Departed Sector 62 hub',
          timestamp: new Date().toISOString(),
        },
      ],
    });

    render(
      <MemoryRouter>
        <ToastProvider>
          <AdminOverviewView />
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('LT100312')).toBeInTheDocument();
    expect(screen.getByText('6 Online')).toBeInTheDocument();
  });

  it('renders DriverHomeView mobile KPIs and dispatch mode controls', () => {
    const onAvail = vi.fn();
    render(
      <MemoryRouter>
        <DriverHomeView
          dashboard={{
            isOnline: true,
            availability: 'BUSY',
            rating: 4.85,
            todaysAssigned: 4,
            pendingPickups: 1,
            completedDeliveries: 12,
            failedDeliveries: 0,
            activeTasks: [{ assignmentId: 11 }],
          }}
          onAvailabilityChange={onAvail}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('4.85 ★')).toBeInTheDocument();
    expect(screen.getByText(/View Today's Delivery Tasks/i)).toBeInTheDocument();
  });

  it('renders CustomerPortal overview with live map and recent shipments', async () => {
    localStorage.setItem('logitrack_access_token', 'tok');
    localStorage.setItem(
      'logitrack_user',
      JSON.stringify({ userId: 14, fullName: 'Priya Sharma', email: 'priya@example.com', role: 'CUSTOMER' })
    );
    vi.spyOn(domainServices.authApi, 'getMe').mockResolvedValue({
      userId: 14,
      fullName: 'Priya Sharma',
      email: 'priya@example.com',
      role: 'CUSTOMER',
    });
    vi.spyOn(domainServices.notificationApi, 'list').mockResolvedValue({ content: [] });
    vi.spyOn(domainServices.notificationApi, 'unreadCount').mockResolvedValue({ unreadCount: 0 });
    vi.spyOn(domainServices.customerApi, 'getDashboard').mockResolvedValue({
      totalShipments: 5,
      pendingShipments: 1,
      activeShipments: 1,
      deliveredShipments: 3,
      cancelledShipments: 0,
      recentShipments: [
        {
          shipmentId: 11,
          trackingNumber: 'LT100312',
          pickupCity: 'Noida',
          deliveryCity: 'Noida',
          shipmentStatus: 'IN_TRANSIT',
        },
      ],
    });
    vi.spyOn(domainServices.customerApi, 'getShipmentDetail').mockResolvedValue({
      shipmentId: 11,
      trackingNumber: 'LT100312',
      shipmentStatus: 'IN_TRANSIT',
      expectedDeliveryDate: '2026-11-28T16:00:00',
      pickupAddress: { city: 'Noida', latitude: 28.62, longitude: 77.36 },
      deliveryAddress: { city: 'Noida', latitude: 28.57, longitude: 77.32 },
      timeline: [{ historyId: 1, newStatus: 'IN_TRANSIT', createdAt: new Date().toISOString() }],
    });

    render(
      <MemoryRouter initialEntries={['/customer']}>
        <ToastProvider>
          <AuthProvider>
            <Routes>
              <Route path="/customer/*" element={<CustomerPortal />} />
            </Routes>
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('mock-leaflet-map')).toBeInTheDocument();
    });
  });
});
