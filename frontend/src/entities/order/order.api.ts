import { api } from '@/shared/api/api';
import type {
  CreateOrderRequest,
  Order,
  OrderListPage,
  OrderListParams,
  OrderPayment,
  Quote,
  QuoteRequest,
} from './order.types';

export async function quoteOrder(body: QuoteRequest): Promise<Quote> {
  const { data } = await api.post<Quote>('/orders/quote', body);
  return data;
}

export async function createOrder(body: CreateOrderRequest, idempotencyKey: string): Promise<Order> {
  const { data } = await api.post<Order>('/orders', body, { headers: { 'Idempotency-Key': idempotencyKey } });
  return data;
}

export async function getOrder(id: string): Promise<Order> {
  const { data } = await api.get<Order>(`/orders/${encodeURIComponent(id)}`);
  return data;
}

export async function getOrderPayment(id: string): Promise<OrderPayment> {
  const { data } = await api.get<OrderPayment>(`/orders/${encodeURIComponent(id)}/payment`);
  return data;
}

export async function cancelOrder(id: string): Promise<Order> {
  const { data } = await api.post<Order>(`/orders/${encodeURIComponent(id)}/cancel`);
  return data;
}

export async function listOrders({ status, ...params }: OrderListParams): Promise<OrderListPage> {
  const { data } = await api.get<OrderListPage>('/orders', { params: { ...params, status: status.join(',') } });
  return data;
}
