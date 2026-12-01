import React, { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import DriverMobileLayout from '../../layouts/DriverMobileLayout';
import { driverApi } from '../../services/domainServices';
import { useDriverGps } from '../../hooks/useDriverGps';
import { useRealtimeSocket } from '../../hooks/useRealtimeSocket';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage } from '../../utils/formatters';
import {
  DriverHistoryView,
  DriverHomeView,
  DriverProfileView,
  DriverRouteMapView,
  DriverTasksView,
} from './DriverViews';

export default function DriverPortal() {
  const { user } = useAuth();
  const toast = useToast();
  const [dashboard, setDashboard] = useState(null);

  const refreshDashboard = useCallback(async () => {
    try {
      const data = await driverApi.getDashboard();
      setDashboard(data);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  }, [toast]);

  useEffect(() => {
    refreshDashboard();
  }, [refreshDashboard]);

  const gpsState = useDriverGps(Boolean(dashboard?.isOnline));

  useRealtimeSocket({
    enabled: Boolean(user),
    destinations: user
      ? [
          {
            topic: `/topic/notifications/${user.userId}`,
            onMessage: (msg) => {
              if (msg?.title) toast.info(msg.title);
              refreshDashboard();
            },
          },
        ]
      : [],
    onPollFallback: refreshDashboard,
    pollIntervalMs: 15000,
  });

  const handleAvailabilityChange = async (isOnline, availability = null) => {
    try {
      await driverApi.updateAvailability({
        isOnline,
        availability: isOnline ? availability || 'AVAILABLE' : 'OFFLINE',
      });
      toast.success(isOnline ? 'You are now On Duty • Online.' : 'Switched Off Duty. GPS sharing stopped.');
      refreshDashboard();
    } catch (err) {
      toast.error(extractErrorMessage(err));
    }
  };

  return (
    <DriverMobileLayout
      isOnline={Boolean(dashboard?.isOnline)}
      onToggleOnline={(nextOnline) => handleAvailabilityChange(nextOnline)}
      gpsLastSynced={gpsState.lastSyncedAt}
    >
      <Routes>
        <Route
          index
          element={<DriverHomeView dashboard={dashboard} onAvailabilityChange={handleAvailabilityChange} />}
        />
        <Route
          path="tasks"
          element={<DriverTasksView tasks={dashboard?.activeTasks || []} onRefresh={refreshDashboard} />}
        />
        <Route path="map" element={<DriverRouteMapView dashboard={dashboard} gpsState={gpsState} />} />
        <Route path="history" element={<DriverHistoryView />} />
        <Route path="profile" element={<DriverProfileView />} />
        <Route path="*" element={<Navigate to="/driver" replace />} />
      </Routes>
    </DriverMobileLayout>
  );
}
