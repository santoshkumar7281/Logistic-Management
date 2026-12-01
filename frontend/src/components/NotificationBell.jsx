import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { notificationApi } from '../services/domainServices';
import { useAuth } from '../context/AuthContext';
import { useRealtimeSocket } from '../hooks/useRealtimeSocket';
import { formatRelativeTime } from '../utils/formatters';

export default function NotificationBell({ lightTheme = true }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [items, setItems] = useState([]);
  const panelRef = useRef(null);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const [pageData, countData] = await Promise.all([
        notificationApi.list(0, 12),
        notificationApi.unreadCount(),
      ]);
      setItems(pageData.content || []);
      setUnread(countData.unreadCount ?? 0);
    } catch {
      // Silent retry on next poll
    }
  }, [user]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useRealtimeSocket({
    enabled: Boolean(user),
    destinations: user
      ? [
          {
            topic: `/topic/notifications/${user.userId}`,
            onMessage: () => loadNotifications(),
          },
        ]
      : [],
    onPollFallback: loadNotifications,
    pollIntervalMs: 18000,
  });

  useEffect(() => {
    const onClickOutside = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const handleMarkRead = async (id) => {
    await notificationApi.markRead(id);
    loadNotifications();
  };

  const handleMarkAllRead = async () => {
    await notificationApi.markAllRead();
    loadNotifications();
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`relative rounded-xl p-2 transition ${
          lightTheme
            ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            : 'text-slate-200 hover:bg-white/10 hover:text-white'
        }`}
        aria-label="Notifications"
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-slate-200 bg-white shadow-2xl z-50">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <span className="text-sm font-bold text-slate-900">Notifications ({unread} unread)</span>
            {unread > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                <CheckCheck className="h-3.5 w-3.5" /> Mark all read
              </button>
            )}
          </div>
          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {items.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500">You are all caught up.</p>
            ) : (
              items.map((n) => (
                <div
                  key={n.notificationId}
                  onClick={() => !n.isRead && handleMarkRead(n.notificationId)}
                  className={`cursor-pointer px-4 py-3 transition hover:bg-slate-50 ${
                    !n.isRead ? 'bg-blue-50/40' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-slate-900">{n.title}</p>
                    <span className="shrink-0 text-[10px] text-slate-400">
                      {formatRelativeTime(n.createdAt)}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

