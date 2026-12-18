import type { OrderView } from '@/api/orders/orders.types.js';
import type { OrderStatus, PaymentStatus, PaymentType, RefundStatus, Role } from '@/generated/prisma/client.js';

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

type Contact = { id: string; name: string; email: string; phone: string | null };

export type AdminOrderDetails = OrderView & {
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
