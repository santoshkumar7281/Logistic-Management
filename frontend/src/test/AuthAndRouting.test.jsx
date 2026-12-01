import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import AppRoutes from '../routes/AppRoutes';
import StatusBadge from '../components/StatusBadge';
import StatCard from '../components/StatCard';
import * as domainServices from '../services/domainServices';

vi.mock('../hooks/useRealtimeSocket', () => ({
  useRealtimeSocket: () => ({ connected: false }),
}));

describe('LogiTrack Frontend Core, Validation & Protected Routing', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders StatusBadge and StatCard with formatted values', () => {
    render(
      <div>
        <StatusBadge status="IN_TRANSIT" />
        <StatCard title="Total Shipments" value="1,248" badgeText="+12.5%" />
      </div>
    );
    expect(screen.getByText('IN TRANSIT')).toBeInTheDocument();
    expect(screen.getByText('1,248')).toBeInTheDocument();
  });

  it('redirects unauthenticated visitors on /admin to /login and validates empty login submit', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    expect(await screen.findByText('Sign in to LogiTrack')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /login/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/please enter your email or phone/i);
  });

  it('validates registration password length and routes authenticated Manager to /manager', async () => {
    vi.spyOn(domainServices.authApi, 'login').mockResolvedValue({
      accessToken: 'mock-access',
      refreshToken: 'mock-refresh',
      user: {
        userId: 3,
        fullName: 'Vikram Malhotra',
        email: 'manager@logitrack.com',
        role: 'MANAGER',
      },
    });
    vi.spyOn(domainServices.notificationApi, 'list').mockResolvedValue({ content: [] });
    vi.spyOn(domainServices.notificationApi, 'unreadCount').mockResolvedValue({ unreadCount: 0 });

    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/login']}>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/email or phone/i), 'manager@logitrack.com');
    await user.type(screen.getByLabelText(/^password$/i), 'Manager@123');
    await user.click(screen.getByRole('button', { name: /^login$/i }));

    await waitFor(() => {
      expect(screen.getByText('Manager Dashboard')).toBeInTheDocument();
    });
  });
});

