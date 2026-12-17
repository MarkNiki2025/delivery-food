'use client';

import { useEffect, useRef } from 'react';
import { sendLocation } from '@/entities/courier/courier.api';
import { useCourierLocationStore } from './courier-location.store';

const MIN_INTERVAL_MS = 4000;

export function useCourierLocation(active: boolean, retryKey = 0) {
  const setPosition = useCourierLocationStore((state) => state.setPosition);
  const setSent = useCourierLocationStore((state) => state.setSent);
  const setError = useCourierLocationStore((state) => state.setError);
  const reset = useCourierLocationStore((state) => state.reset);
  const lastSentAt = useRef(0);

  useEffect(() => {
    if (!active) {
      reset();
      return;
    }
    if (!('geolocation' in navigator)) {
      setError('UNAVAILABLE');
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (geo) => {
        setError(null);
        const point = { lat: geo.coords.latitude, lng: geo.coords.longitude };
        setPosition(point);
        const now = Date.now();
        if (now - lastSentAt.current < MIN_INTERVAL_MS) return;
        lastSentAt.current = now;
        void sendLocation(point)
          .then(() => {
            setSent(now);
            setError(null);
          })
          .catch(() => setError('SEND_FAILED'));
      },
      (error) =>
        setError(error.code === error.PERMISSION_DENIED ? 'DENIED' : 'UNAVAILABLE'),
      { enableHighAccuracy: true, maximumAge: 0 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [active, retryKey, setPosition, setSent, setError, reset]);
}
