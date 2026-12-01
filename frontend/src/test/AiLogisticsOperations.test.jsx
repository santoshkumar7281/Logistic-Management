import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { ToastProvider } from '../context/ToastContext';
import ManagerOverviewView from '../pages/manager/ManagerOverviewView';
import { DriverRouteMapView } from '../pages/driver/DriverViews';
import * as domainServices from '../services/domainServices';

vi.mock('../hooks/useRealtimeSocket', () => ({
  useRealtimeSocket: () => ({ connected: true }),
}));

vi.mock('../components/LiveMap', () => ({
  default: ({ markers = [] }) => (
    <div data-testid="mock-live-map">Map Pins: {markers.length}</div>
  ),
}));

describe('AI Logistics Operations Dashboard, Recommendations Approval & Simulated GPS', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Manager Logistics Operations Dashboard with fleet utilization, 3-pin map, risk table, and Approve/Reject AI actions', async () => {
    vi.spyOn(domainServices.managerApi, 'getDashboard').mockResolvedValue({
      totalShipments: 18,
      pendingShipments: 2,
      verifiedUnassignedShipments: 1,
      assignedShipments: 2,
      inTransitShipments: 3,
      deliveredShipments: 10,
      failedDeliveries: 1,
      delayedShipments: 2,
      availableDrivers: 3,
      busyDrivers: 2,
      offlineDrivers: 1,
      availableVehicles: 2,
      totalVehicles: 5,
      fleetUtilizationPercent: 60.0,
      openComplaints: 1,
      cancellationRequests: 0,
      pendingRecommendationsCount: 1,
      weeklyPerformance: [{ day: 'Sun', delivered: 4, failed: 0 }],
      riskDistribution: [
        { status: 'LOW', count: 3, percentage: 50.0 },
        { status: 'MEDIUM', count: 1, percentage: 16.7 },
        { status: 'HIGH', count: 2, percentage: 33.3 },
      ],
      statusDistribution: [
        { status: 'PENDING', count: 3, percentage: 16.7 },
        { status: 'IN_TRANSIT', count: 5, percentage: 27.8 },
        { status: 'DELIVERED', count: 10, percentage: 55.5 },
      ],
      liveFleetMarkers: [
        {
          shipmentId: 104,
          driverId: 7,
          driverName: 'David Kumar',
          driverPhone: '+919810030001',
          vehicleRegistration: 'UP16AB4821',
          trackingNumber: 'LT100312',
          shipmentStatus: 'IN_TRANSIT',
          driverLatitude: 28.5965,
          driverLongitude: 77.3452,
          pickupLatitude: 28.6279,
          pickupLongitude: 77.3648,
          pickupLabel: 'Sector 62 Hub',
          deliveryLatitude: 28.5707,
          deliveryLongitude: 77.326,
          deliveryLabel: 'Sector 18 Noida',
          etaMinutes: 22,
          telemetrySource: 'SIMULATED_GPS',
          riskLevel: 'LOW',
          delayFlagged: false,
        },
      ],
    });

    vi.spyOn(domainServices.managerApi, 'getRecommendations').mockResolvedValue([
      {
        recommendationId: 51,
        shipmentId: 105,
        trackingNumber: 'LT100321',
        originCity: 'Noida',
        destinationCity: 'Gurugram',
        priority: 'SAME_DAY',
        shipmentStatus: 'VERIFIED',
        actionType: 'ASSIGN_DRIVER',
        recommendedDriverId: 8,
        recommendedDriverName: 'Arjun Singh',
        recommendedVehicleRegistration: 'DL01CA9034',
        recommendedVehicleType: 'BIKE',
        suitabilityScore: 92.4,
        estimatedEtaMinutes: 54,
        riskLevel: 'HIGH',
        riskScore: 0.78,
        reason: 'Closest available courier within 1.6 km of pickup',
        recommendationStatus: 'PENDING',
      },
    ]);

    const approveSpy = vi.spyOn(domainServices.managerApi, 'approveRecommendation').mockResolvedValue({
      recommendationId: 51,
      recommendationStatus: 'APPROVED',
    });

    vi.spyOn(domainServices.aiApi, 'getRiskOverview').mockResolvedValue([
      {
        shipmentId: 105,
        trackingNumber: 'LT100321',
        originCity: 'Noida',
        destinationCity: 'Gurugram',
        priority: 'SAME_DAY',
        shipmentStatus: 'VERIFIED',
        distanceKm: 25.4,
        weightKg: 3.4,
        riskScore: 0.78,
        riskLevel: 'HIGH',
        predictedDelayMinutes: 19,
        riskFactors: 'Strict SAME_DAY SLA priority; Tight delivery deadline',
      },
    ]);

    vi.spyOn(domainServices.aiApi, 'getRiskMetrics').mockResolvedValue({
      champion_model: 'logistic_regression',
      champion_version: 'risk-log-v1.0.0',
      champion_roc_auc: 0.9614,
      champion_f1_score: 0.9023,
      champion_accuracy: 0.895,
      data_source: 'SYNTHETIC_BOOTSTRAP',
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <ManagerOverviewView />
        </ToastProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('60%')).toBeInTheDocument();
      expect(screen.getByText('2 / 5')).toBeInTheDocument();
      // 1 active dispatch -> 3 pins (Pickup + Driver + Destination)
      expect(screen.getByTestId('mock-live-map')).toHaveTextContent('Map Pins: 3');
    });

    expect(await screen.findByText('+19 mins')).toBeInTheDocument();

    await user.click(await screen.findByRole('button', { name: /Approve & Execute/i }));
    await waitFor(() => {
      expect(approveSpy).toHaveBeenCalledWith(51, 'Manager approved ASSIGN_DRIVER');
    });
  });

  it('allows Driver to trigger Normal and Slow-Traffic Simulated GPS steps labeled SIMULATED_GPS', async () => {
    const simSpy = vi.fn().mockResolvedValue({ delayAlertsTriggered: 1 });
    const user = userEvent.setup();

    render(
      <MemoryRouter>
        <ToastProvider>
          <DriverRouteMapView
            dashboard={{
              isOnline: true,
              activeTasks: [
                {
                  assignmentId: 11,
                  shipmentId: 104,
                  trackingNumber: 'LT100312',
                  recipientName: 'Priya Sharma',
                  pickupAddress: { latitude: 28.62, longitude: 77.36, addressLine: 'Sec 62' },
                  deliveryAddress: { latitude: 28.57, longitude: 77.32, addressLine: 'Sec 18' },
                },
              ],
            }}
            gpsState={{
              coords: { latitude: 28.59, longitude: 77.34 },
              telemetrySource: 'SIMULATED_GPS',
              gpsError: null,
              simulateStep: simSpy,
            }}
          />
        </ToastProvider>
      </MemoryRouter>
    );

    expect(screen.getByText('SIMULATED GPS')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Simulate Slow Traffic/i }));
    expect(simSpy).toHaveBeenCalledWith(104, 'CONGESTED');
  });
});
