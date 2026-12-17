import { create } from 'zustand';
import type { Point } from '@/entities/courier/courier.types';

type CourierLocationState = {
  position: Point | null;
  mockPosition: Point | null;
  lastSentAt: number | null;
  error: 'DENIED' | 'UNAVAILABLE' | 'SEND_FAILED' | null;
  setPosition: (position: Point) => void;
  setMockPosition: (position: Point | null) => void;
  setSent: (at: number) => void;
  setError: (error: 'DENIED' | 'UNAVAILABLE' | 'SEND_FAILED' | null) => void;
  reset: () => void;
};

export const useCourierLocationStore = create<CourierLocationState>((set) => ({
  position: null,
  mockPosition: null,
  lastSentAt: null,
  error: null,
  setPosition: (position) => set({ position }),
  setMockPosition: (mockPosition) => set({ mockPosition }),
  setSent: (at) => set({ lastSentAt: at }),
  setError: (error) => set({ error }),
  reset: () => set({ position: null, lastSentAt: null, error: null }),
}));
