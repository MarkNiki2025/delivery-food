import type { Socket } from 'socket.io';
import type { AuthUser } from '@/api/auth/auth.types.js';
import type { OrderView } from '@/api/orders/orders.types.js';

export type AuthedSocket = Socket<Record<string, never>, Record<string, never>, Record<string, never>, { user: AuthUser }>;

export type JoinAck = { ok: true; historyId: string; order: OrderView } | { ok: false; code: 'NOT_FOUND' };

export const ORDER_VIEWS = 'ORDER_VIEWS';

export type OrderViews = { findVisible(user: AuthUser, id: string): Promise<OrderView> };
