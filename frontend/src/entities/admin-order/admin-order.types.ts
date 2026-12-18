import type { Role } from '@/features/auth/auth.types';
import type { Order, OrderStatus } from '@/entities/order/order.types';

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

export type AdminOrdersListParams = {
  status?: OrderStatus[];
  restaurantId?: string;
  q?: string;
  from?: string;
  to?: string;
  cursor?: string;
};

export type AdminOrdersPage = { items: AdminOrderRow[]; nextCursor: string | null };

type PaymentType = 'ORDER' | 'TIP';
type PaymentStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELED';
type RefundStatus = 'PENDING' | 'SUCCEEDED' | 'FAILED';
type Contact = { id: string; name: string; email: string; phone: string | null };

export type AdminOrderDetails = Order & {
  history: {
    id: string;
    from: OrderStatus | null;
    to: OrderStatus;
    actorRole: Role | null;
    reason: string | null;
    comment: string | null;
    createdAt: string;
  }[];
  payments: { type: PaymentType; amount: number; status: PaymentStatus; createdAt: string }[];
  refunds: { amount: number; reason: string; status: RefundStatus; createdAt: string }[];
  contacts: { client: Contact; courier: Contact | null };
};

export type CancelAdminOrderRequest = { reason: string; comment?: string };
