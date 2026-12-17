import type { Order, OrderStatus } from '@/entities/order/order.types';
import { api } from '@/shared/api/api';

export const REJECT_REASONS = ['OUT_OF_STOCK', 'TOO_BUSY', 'CLOSING', 'OTHER'] as const;

export type RejectReason = (typeof REJECT_REASONS)[number];

export type CabinetOrdersPage = { items: Order[]; nextCursor: string | null };

const path = (id: string, action: string) => `/cabinet/orders/${encodeURIComponent(id)}/${action}`;

export async function listCabinetOrders(status: OrderStatus[], limit: number): Promise<CabinetOrdersPage> {
  const { data } = await api.get<CabinetOrdersPage>('/cabinet/orders', { params: { status: status.join(','), limit } });
  return data;
}

export async function acceptOrder(id: string): Promise<Order> {
  const { data } = await api.post<Order>(path(id, 'accept'));
  return data;
}

export async function rejectOrder(id: string, body: { reason: RejectReason; comment?: string }): Promise<Order> {
  const { data } = await api.post<Order>(path(id, 'reject'), body);
  return data;
}

export async function markOrderReady(id: string): Promise<Order> {
  const { data } = await api.post<Order>(path(id, 'ready'));
  return data;
}
