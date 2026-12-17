'use client';

import { useEffect, useRef } from 'react';
import { sendLocation } from '@/entities/courier/courier.api';
import type { Point } from '@/entities/courier/courier.types';
import { useCourierLocationStore } from './courier-location.store';

const MIN_INTERVAL_MS = 4000;
const LOCATION_HEARTBEAT_MS = 20_000;

export function useCourierLocation(active: boolean, retryKey = 0) {
  const setPosition = useCourierLocationStore((state) => state.setPosition);
  const mockPosition = useCourierLocationStore((state) => state.mockPosition);
  const setSent = useCourierLocationStore((state) => state.setSent);
  const setError = useCourierLocationStore((state) => state.setError);
  const reset = useCourierLocationStore((state) => state.reset);
  const lastSentAt = useRef(0);
  const latestPosition = useRef<Point | null>(null);

  useEffect(() => {
    if (!active) {
      latestPosition.current = null;
      lastSentAt.current = 0;
      reset();
      return;
    }
    const sendPosition = (point: Point) => {
      const now = Date.now();
      if (now - lastSentAt.current < MIN_INTERVAL_MS) return;
      lastSentAt.current = now;
      void sendLocation(point)
        .then(() => {
          setSent(now);
          setError(null);
        })
        .catch(() => setError('SEND_FAILED'));
    };

    if (mockPosition) {
      latestPosition.current = mockPosition;
      lastSentAt.current = 0;
      setPosition(mockPosition);
      setError(null);
      sendPosition(mockPosition);
      const heartbeatId = window.setInterval(() => sendPosition(mockPosition), LOCATION_HEARTBEAT_MS);
      return () => window.clearInterval(heartbeatId);
    }

    if (!('geolocation' in navigator)) {
      setError('UNAVAILABLE');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (geo) => {
        setError(null);
        const point = { lat: geo.coords.latitude, lng: geo.coords.longitude };
        latestPosition.current = point;
        setPosition(point);
        sendPosition(point);
      },
      (error) => setError(error.code === error.PERMISSION_DENIED ? 'DENIED' : 'UNAVAILABLE'),
      { enableHighAccuracy: true, maximumAge: 0 },
    );
    const heartbeatId = window.setInterval(() => {
      if (latestPosition.current) sendPosition(latestPosition.current);
    }, LOCATION_HEARTBEAT_MS);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      window.clearInterval(heartbeatId);
    };
  }, [active, retryKey, mockPosition, setPosition, setSent, setError, reset]);
}
