import type { OrderStatus } from '@/entities/order/order.types';

export type AdminOrdersFilterState = {
  status: OrderStatus[];
  q: string;
  from: string | null;
  to: string | null;
};
