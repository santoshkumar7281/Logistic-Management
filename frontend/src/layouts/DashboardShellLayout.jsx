import React, { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { LogOut, Menu, Search, Truck, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import NotificationBell from '../components/NotificationBell';
import { DashboardViewMotion } from '../components/motion/AnimatedPrimitives';

export default function DashboardShellLayout({
  roleLabel,
  navItems = [],
  pageTitle,
  pageSubtitle,
  headerAction = null,
  children,
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const reduceMotion = useReducedMotion();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickTrack, setQuickTrack] = useState('');

  const handleQuickSearch = (e) => {
    e.preventDefault();
    const code = quickTrack.trim();
    if (!code) return;
    if (user?.role === 'CUSTOMER') {
      navigate(`/customer/track?code=${encodeURIComponent(code)}`);
    } else if (user?.role === 'MANAGER') {
      navigate(`/manager/shipments?search=${encodeURIComponent(code)}`);
    } else if (user?.role === 'ADMIN') {
      navigate(`/admin/shipments?search=${encodeURIComponent(code)}`);
    } else {
      navigate(`/track/${encodeURIComponent(code)}`);
    }
    setQuickTrack('');
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const SidebarContent = () => (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#061229] via-[#040d20] to-[#020712] text-slate-200 border-r border-cyan-500/15">
      {/* Futuristic Brand Header */}
      <Link
        to="/"
        className="flex items-center gap-3 px-6 py-5 border-b border-cyan-400/10 transition hover:bg-white/[0.03]"
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-400 text-white shadow-[0_0_20px_rgba(56,189,248,0.45)]">
          <Truck className="h-5 w-5" />
        </div>
        <div>
          <span className="text-lg font-extrabold tracking-tight text-white">
            Logi<span className="text-cyan-400">Track</span>
          </span>
          <p className="text-[11px] font-medium text-cyan-300/90">{roleLabel}</p>
        </div>
      </Link>

      {/* Navigation with Animated Active Indicator */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition ${
                  isActive
                    ? 'text-white'
                    : 'text-slate-300 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId={reduceMotion ? undefined : `sidebar-active-${roleLabel}`}
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500/90 shadow-[0_6px_18px_-4px_rgba(37,99,235,0.65)]"
                    />
                  )}
                  {Icon && <Icon className="relative z-10 h-4 w-4 shrink-0" />}
                  <span className="relative z-10">{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      {/* Bottom User Card */}
      <div className="border-t border-cyan-400/10 p-4">
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-cyan-500 text-xs font-bold text-white shadow-sm">
            {(user?.fullName || 'U').slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-white">{user?.fullName}</p>
            <p className="truncate text-[11px] text-cyan-300/80">{user?.role}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            title="Sign out"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-300"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f4f7fb]">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block">
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {/* Animated Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex lg:hidden"
          >
            <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
            <motion.div
              initial={reduceMotion ? false : { x: '-100%' }}
              animate={{ x: 0 }}
              exit={reduceMotion ? undefined : { x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 34 }}
              className="relative z-10 w-64 max-w-[80vw]"
            >
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="absolute right-3 top-4 z-20 rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
              <SidebarContent />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/90 px-4 py-3.5 shadow-[0_2px_14px_-6px_rgba(15,23,42,0.08)] backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl">
                  {pageTitle}
                </h1>
                {pageSubtitle && <p className="text-xs text-slate-500">{pageSubtitle}</p>}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <form onSubmit={handleQuickSearch} className="hidden md:block">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={quickTrack}
                    onChange={(e) => setQuickTrack(e.target.value)}
                    placeholder="Track number (e.g., LT100312)..."
                    className="w-64 rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-800 placeholder-slate-400 transition focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </form>
              <NotificationBell />
              {headerAction}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <DashboardViewMotion routeKey={pathname}>{children}</DashboardViewMotion>
        </main>
      </div>
    </div>
  );
}
