import type { OrderStatus } from '@/generated/prisma/client.js';

export type AdminOrderFlag = 'NO_COURIER' | 'DELAYED';

export type AdminOrderRow = {
  id: string;
  number: number;
  status: OrderStatus;
  createdAt: string;
  paidAt: string | null;
  restaurant: { id: string; name: string };
  client: { id: string; name: string; email: string };
  courier: { id: string; name: string } | null;
  total: number;
  refundedTotal: number;
  flags: AdminOrderFlag[];
};

export type AdminLiveView = {
  counts: Record<OrderStatus, number>;
  orders: AdminOrderRow[];
};
