import type { Socket } from 'socket.io';
import type { AuthUser } from '@/api/auth/auth.types.js';
import type { OrderView } from '@/api/orders/orders.types.js';

export type AuthedSocket = Socket<Record<string, never>, Record<string, never>, Record<string, never>, { user: AuthUser }>;

export type JoinAck = { ok: true; historyId: string; order: OrderView } | { ok: false; code: 'NOT_FOUND' };

export const ORDER_VIEWS = 'ORDER_VIEWS';

export type OrderViews = { findVisible(user: AuthUser, id: string): Promise<OrderView> };

export const COURIER_LOCATIONS = 'COURIER_LOCATIONS';

export type CourierLocations = {
  updateLocation(courierId: string, point: { lat: number; lng: number }): Promise<boolean>;
};

export type CourierLocationEvent = { orderId: string; lat: number; lng: number; etaMinutes: number | null; at: string };

export type LocationAck = { ok: true } | { ok: false; code: 'COURIER_OFFLINE' | 'VALIDATION_FAILED' | 'FORBIDDEN' };
