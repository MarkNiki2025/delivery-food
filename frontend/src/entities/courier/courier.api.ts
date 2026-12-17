import type { Order } from '@/entities/order/order.types';
import { api } from '@/shared/api/api';
import type { CourierMe, Point } from './courier.types';

export async function getCourierMe(): Promise<CourierMe> {
  const { data } = await api.get<CourierMe>('/courier/me');
  return data;
}

export async function goOnline(): Promise<void> {
  await api.post('/courier/online');
}

export async function goOffline(): Promise<void> {
  await api.post('/courier/offline');
}

export async function sendLocation(point: Point): Promise<void> {
  await api.post('/courier/location', point);
}

export async function acceptOffer(id: string): Promise<Order> {
  const { data } = await api.post<Order>(`/courier/offers/${encodeURIComponent(id)}/accept`);
  return data;
}

export async function declineOffer(id: string): Promise<void> {
  await api.post(`/courier/offers/${encodeURIComponent(id)}/decline`);
}

export async function pickUpOrder(id: string): Promise<Order> {
  const { data } = await api.post<Order>(`/courier/orders/${encodeURIComponent(id)}/pick-up`);
  return data;
}

export async function deliverOrder(id: string): Promise<Order> {
  const { data } = await api.post<Order>(`/courier/orders/${encodeURIComponent(id)}/deliver`);
  return data;
}
