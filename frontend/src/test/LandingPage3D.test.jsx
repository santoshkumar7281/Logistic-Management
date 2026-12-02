import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import AppRoutes from '../routes/AppRoutes';
import * as domainServices from '../services/domainServices';

vi.mock('../hooks/useRealtimeSocket', () => ({
  useRealtimeSocket: () => ({ connected: false }),
}));

describe('LogiTrack Interactive 3D Landing Page & Preserved Auth Flow', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders 3D hero, sticky navbar, 8 modules, 6-step workflow, AI section, demo stats, and footer at /', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    // Exact Hero heading & description
    expect(
      await screen.findByRole('heading', {
        name: /Move Every Delivery Smarter with LogiTrack/i,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /An intelligent logistics management platform that connects shipments, drivers, vehicles, and customers through smart automation and predictive delivery intelligence\./i
      )
    ).toBeInTheDocument();

    // Lazy-loaded 3D viewport renders cleanly (using WebGL or non-WebGL fallback in jsdom)
    expect(
      await screen.findByTestId('three-logistics-viewport', {}, { timeout: 8000 })
    ).toBeInTheDocument();

    // All 8 required LogiTrack modules
    expect(screen.getAllByText('AI-Powered Delivery Risk Prediction').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Intelligent Dispatch Recommendations').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Shipment Management').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Driver Management').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Fleet and Vehicle Management').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Delivery Tracking').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Customer Management').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Payment and Billing').length).toBeGreaterThan(0);

    // Planned features honestly labeled UPCOMING
    expect(screen.getAllByText('UPCOMING').length).toBeGreaterThanOrEqual(3);

    // 6-step workflow & AI Intelligence section
    expect(screen.getByText('Customer creates a shipment')).toBeInTheDocument();
    expect(
      screen.getByText('Driver completes delivery and customer receives status updates')
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: /Predict Problems Before They Become Delivery Delays\./i,
      })
    ).toBeInTheDocument();

    // Demo benchmark label, Cinematic CTA & responsive mobile menu + legal modal
    expect(screen.getByText(/Illustrative Sample Demo Metrics/i)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /Ready to Make Your Logistics Smarter\?/i })
    ).toBeInTheDocument();
    expect(screen.getByText('Delhi NCR Hub')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Open navigation menu/i }));
    expect(screen.getByRole('button', { name: /Close navigation menu/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Privacy Policy/i }));
    expect(screen.getByRole('dialog')).toHaveTextContent(/Explicit Customer Consent/i);
    await user.click(screen.getByRole('button', { name: /Close modal/i }));
  });

  it('connects Get Started -> 3D RegisterPage and Login -> 3D LoginPage -> Customer Dashboard seamlessly', async () => {
    vi.spyOn(domainServices.authApi, 'login').mockResolvedValue({
      accessToken: 'cust-token',
      refreshToken: 'cust-refresh',
      user: {
        userId: 12,
        fullName: 'Priya Sharma',
        email: 'priya.sharma@example.com',
        role: 'CUSTOMER',
      },
    });
    vi.spyOn(domainServices.customerApi, 'getDashboard').mockResolvedValue({
      totalShipments: 3,
      activeShipments: 1,
      deliveredShipments: 2,
      totalSpent: 840,
      recentShipments: [],
    });
    vi.spyOn(domainServices.notificationApi, 'list').mockResolvedValue({ content: [] });
    vi.spyOn(domainServices.notificationApi, 'unreadCount').mockResolvedValue({ unreadCount: 0 });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    // 1. Click hero "Get Started" -> transitions to 3D RegisterPage preserving OTP & validation
    const getStartedLinks = await screen.findAllByRole('link', { name: /Get Started/i });
    await user.click(getStartedLinks[0]);
    expect(await screen.findByRole('heading', { name: /Create Customer Account/i })).toBeInTheDocument();
    expect(await screen.findByTestId('auth-3d-bg-register', {}, { timeout: 10000 })).toBeInTheDocument();

    // 2. Navigate to 3D LoginPage -> Remember Me + Customer Dashboard redirect
    await user.click(screen.getByRole('link', { name: /Sign in/i }));
    expect(await screen.findByText('Sign in to LogiTrack')).toBeInTheDocument();
    expect(await screen.findByTestId('auth-3d-bg-login', {}, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.getAllByText(/Welcome Back/i).length).toBeGreaterThan(0);
    expect(screen.getByRole('checkbox', { name: /Remember my email \/ phone/i })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/email or phone/i), 'priya.sharma@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'Customer@123');
    await user.click(screen.getByRole('button', { name: /^login$/i }));

    await waitFor(() => {
      expect(screen.getByText('Customer Dashboard')).toBeInTheDocument();
    });
  });
});
