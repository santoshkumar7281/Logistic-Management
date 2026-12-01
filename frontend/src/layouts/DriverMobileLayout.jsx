import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Home, ClipboardList, MapPin, History, User, LogOut, Truck, Radio } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import NotificationBell from '../components/NotificationBell';

const DRIVER_TABS = [
  { to: '/driver', label: 'Home', icon: Home, end: true },
  { to: '/driver/tasks', label: 'Tasks', icon: ClipboardList },
  { to: '/driver/map', label: 'Route Map', icon: MapPin },
  { to: '/driver/history', label: 'History', icon: History },
  { to: '/driver/profile', label: 'Profile', icon: User },
];

export default function DriverMobileLayout({
  isOnline = false,
  onToggleOnline = null,
  gpsLastSynced = null,
  children,
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-slate-100 pb-20">
      {/* Top Dark-Navy Mobile App Header */}
      <header className="sticky top-0 z-30 bg-navy-900 text-white shadow-md">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold leading-tight">LogiTrack Driver</p>
              <p className="text-[11px] text-slate-300">Hello, {user?.fullName?.split(' ')[0] || 'Driver'}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onToggleOnline && (
              <button
                type="button"
                onClick={() => onToggleOnline(!isOnline)}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  isOnline
                    ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/40'
                    : 'bg-slate-700 text-slate-200'
                }`}
              >
                <Radio className={`h-3.5 w-3.5 ${isOnline ? 'animate-pulse' : ''}`} />
                {isOnline ? 'On Duty • Online' : 'Off Duty'}
              </button>
            )}
            <NotificationBell lightTheme={false} />
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-lg p-2 text-slate-300 hover:bg-white/10 hover:text-white"
              title="Logout"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
        {isOnline && gpsLastSynced && (
          <div className="bg-emerald-950/90 px-4 py-1 text-center text-[11px] font-medium text-emerald-300">
            GPS Live Sharing Active • Last synced {new Date(gpsLastSynced).toLocaleTimeString()}
          </div>
        )}
      </header>

      {/* Mobile-First Content Container */}
      <main className="mx-auto max-w-2xl p-4 space-y-4">{children}</main>

      {/* Bottom Mobile Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {DRIVER_TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                end={tab.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 py-2.5 text-[11px] font-semibold transition ${
                    isActive ? 'text-blue-600' : 'text-slate-500 hover:text-slate-800'
                  }`
                }
              >
                <Icon className="h-5 w-5" />
                <span>{tab.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

