import { useCallback, useEffect, useRef, useState } from 'react';
import { driverApi } from '../services/domainServices';

/**
 * Streams periodic browser GPS coordinates while the Driver is On Duty (`isOnline === true`)
 * and distinguishes real HTML5 Geolocation (`REAL_GPS`) from demo simulation (`SIMULATED_GPS`).
 */
export function useDriverGps(isOnline) {
  const [coords, setCoords] = useState(null);
  const [telemetrySource, setTelemetrySource] = useState(null);
  const [gpsError, setGpsError] = useState(null);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const watchIdRef = useRef(null);
  const lastPushEpochRef = useRef(0);

  const pushCoordsToBackend = useCallback(
    async (latitude, longitude, speedKmh = 28.0, heading = 180.0, source = 'REAL_GPS') => {
      try {
        const res = await driverApi.pushLocation({
          latitude: Number(latitude.toFixed(6)),
          longitude: Number(longitude.toFixed(6)),
          speedKmh,
          heading,
          telemetrySource: source,
        });
        setCoords({ latitude, longitude });
        setTelemetrySource(res.telemetrySource || source);
        setLastSyncedAt(res.recordedAt || new Date().toISOString());
        setGpsError(null);
        return res;
      } catch (err) {
        setGpsError(err.response?.data?.message || 'Unable to sync GPS fix.');
        throw err;
      }
    },
    []
  );

  const simulateStep = useCallback(async (shipmentId = null, speedProfile = 'NORMAL') => {
    try {
      const res = await driverApi.simulateGpsStep({ shipmentId, speedProfile });
      if (res.latitude != null && res.longitude != null) {
        setCoords({ latitude: Number(res.latitude), longitude: Number(res.longitude) });
      }
      setTelemetrySource('SIMULATED_GPS');
      setLastSyncedAt(res.recordedAt || new Date().toISOString());
      setGpsError(null);
      return res;
    } catch (err) {
      setGpsError(err.response?.data?.message || 'Unable to simulate GPS step.');
      throw err;
    }
  }, []);

  useEffect(() => {
    if (!isOnline) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return undefined;
    }

    if (!navigator.geolocation) {
      setGpsError('Browser Geolocation unavailable — use Simulated GPS buttons below for testing.');
      return undefined;
    }

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        if (now - lastPushEpochRef.current < 10000) return;
        lastPushEpochRef.current = now;

        const speedKmh =
          pos.coords.speed && pos.coords.speed > 0 ? Number((pos.coords.speed * 3.6).toFixed(1)) : 24.0;
        const heading =
          pos.coords.heading && pos.coords.heading >= 0 ? Number(pos.coords.heading.toFixed(1)) : 0.0;
        pushCoordsToBackend(pos.coords.latitude, pos.coords.longitude, speedKmh, heading, 'REAL_GPS').catch(
          () => {}
        );
      },
      () => {
        setGpsError('Browser GPS permission denied — Simulated GPS Demo Mode is available below.');
      },
      { enableHighAccuracy: true, maximumAge: 8000, timeout: 12000 }
    );

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [isOnline, pushCoordsToBackend]);

  return {
    coords,
    telemetrySource,
    gpsError,
    lastSyncedAt,
    pushManualLocation: pushCoordsToBackend,
    simulateStep,
  };
}
