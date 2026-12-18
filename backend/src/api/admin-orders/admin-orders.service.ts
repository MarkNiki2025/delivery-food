import { Injectable } from '@nestjs/common';
import { isDelayed, isNoCourier } from '@/common/utils/order-flags.js';
import { type OrderStatus, Prisma } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import type { AdminLiveView, AdminOrderFlag, AdminOrderRow } from './admin-orders.types.js';

const ACTIVE_STATUSES: OrderStatus[] = ['PAID', 'ACCEPTED', 'PREPARING', 'READY', 'PICKED_UP'];
const LIVE_LIMIT = 200;

const ROW_SELECT = {
  id: true,
  number: true,
  status: true,
  createdAt: true,
  paidAt: true,
  total: true,
  refundedTotal: true,
  distanceM: true,
  courierId: true,
  dispatchStartedAt: true,
  restaurant: { select: { id: true, name: true, avgPrepMinutes: true } },
  client: { select: { id: true, name: true, email: true } },
  courier: { select: { id: true, name: true } },
} satisfies Prisma.OrderSelect;

type RowSource = Prisma.OrderGetPayload<{ select: typeof ROW_SELECT }>;

@Injectable()
export class AdminOrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async live(): Promise<AdminLiveView> {
    const [groups, orders] = await Promise.all([
      this.prisma.order.groupBy({ by: ['status'], where: { status: { in: ACTIVE_STATUSES } }, _count: true }),
      this.prisma.order.findMany({
        where: { status: { in: ACTIVE_STATUSES } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: LIVE_LIMIT,
        select: ROW_SELECT,
      }),
    ]);
    const counts = Object.fromEntries(ACTIVE_STATUSES.map((status) => [status, 0])) as Record<OrderStatus, number>;
    for (const group of groups) counts[group.status] = group._count;
    const now = new Date();
    return { counts, orders: orders.map((order) => this.toRow(order, now)) };
  }

  private toRow(order: RowSource, now: Date): AdminOrderRow {
    const flags: AdminOrderFlag[] = [];
    if (isNoCourier(order, now)) flags.push('NO_COURIER');
    if (isDelayed({ ...order, avgPrepMinutes: order.restaurant.avgPrepMinutes }, now)) flags.push('DELAYED');
    return {
      id: order.id,
      number: order.number,
      status: order.status,
      createdAt: order.createdAt.toISOString(),
      paidAt: order.paidAt?.toISOString() ?? null,
      restaurant: { id: order.restaurant.id, name: order.restaurant.name },
      client: order.client,
      courier: order.courier,
      total: order.total,
      refundedTotal: order.refundedTotal,
      flags,
    };
  }
}
