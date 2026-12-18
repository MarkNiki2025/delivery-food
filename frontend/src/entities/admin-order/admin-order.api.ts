import { api } from '@/shared/api/api';
import type {
  AdminLiveView,
  AdminOrderDetails,
  AdminOrdersListParams,
  AdminOrdersPage,
  CancelAdminOrderRequest,
} from './admin-order.types';

export async function getAdminLive(): Promise<AdminLiveView> {
  const { data } = await api.get<AdminLiveView>('/admin/orders/live');
  return data;
}

export async function listAdminOrders(params: AdminOrdersListParams): Promise<AdminOrdersPage> {
  const { data } = await api.get<AdminOrdersPage>('/admin/orders', {
    params: { ...params, status: params.status && params.status.length > 0 ? params.status.join(',') : undefined },
  });
  return data;
}

export async function getAdminOrder(id: string): Promise<AdminOrderDetails> {
  const { data } = await api.get<AdminOrderDetails>(`/admin/orders/${encodeURIComponent(id)}`);
  return data;
}

export async function cancelAdminOrder(id: string, body: CancelAdminOrderRequest): Promise<AdminOrderDetails> {
  const { data } = await api.post<AdminOrderDetails>(`/admin/orders/${encodeURIComponent(id)}/cancel`, body);
  return data;
}
