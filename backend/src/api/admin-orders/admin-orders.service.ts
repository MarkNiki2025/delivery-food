import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { transition } from '@/api/orders/order-state-machine.js';
import { OrdersService } from '@/api/orders/orders.service.js';
import { PromoCodesService } from '@/api/promo-codes/promo-codes.service.js';
import { RealtimeService } from '@/api/realtime/realtime.service.js';
import { RefundsService } from '@/api/refunds/refunds.service.js';
import { AppException } from '@/common/errors/app.exception.js';
import { type CursorPage, afterCursor, toCursorPage } from '@/common/pagination/cursor.js';
import { kyivDayStart } from '@/common/utils/kyiv-day.js';
import { isDelayed, isNoCourier } from '@/common/utils/order-flags.js';
import { type OrderStatus, Prisma } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import type { AdminLiveView, AdminOrderDetails, AdminOrderFlag, AdminOrderRow } from './admin-orders.types.js';
import type { CancelAdminOrderDto } from './dto/cancel-admin-order.dto.js';
import type { ListAdminOrdersDto } from './dto/list-admin-orders.dto.js';

const ACTIVE_STATUSES: OrderStatus[] = ['PAID', 'ACCEPTED', 'PREPARING', 'READY', 'PICKED_UP'];
const LIVE_LIMIT = 200;
const DAY_MS = 86_400_000;
const ADMIN_VIEWER = { id: 'admin', role: 'ADMIN' } as const;
const CONTACT_SELECT = { id: true, name: true, email: true, phone: true } satisfies Prisma.UserSelect;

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
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly promoCodes: PromoCodesService,
    private readonly refunds: RefundsService,
    private readonly realtime: RealtimeService,
  ) {}

  async cancel(admin: AuthUser, id: string, dto: CancelAdminOrderDto): Promise<AdminOrderDetails> {
    const order = await this.prisma.order.findUnique({ where: { id }, select: { status: true, courierId: true } });
    if (!order) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    const { refund, offeredTo } = await this.prisma.$transaction(async (tx) => {
      await transition(tx, {
        orderId: id,
        from: order.status,
        to: 'CANCELLED',
        actor: 'ADMIN',
        actorId: admin.id,
        reason: dto.reason,
        comment: dto.comment,
      });
      await tx.$executeRaw`
        UPDATE "CourierProfile" SET "activeOrderId" = NULL, "updatedAt" = now() WHERE "activeOrderId" = ${id}`;
      const pending = await tx.deliveryOffer.findMany({
        where: { orderId: id, status: 'PENDING' },
        select: { id: true, courierId: true },
      });
      await tx.deliveryOffer.updateMany({
        where: { id: { in: pending.map((offer) => offer.id) }, status: 'PENDING' },
        data: { status: 'EXPIRED' },
      });
      await this.promoCodes.release(tx, id);
      await tx.adminAction.create({
        data: {
          adminId: admin.id,
          action: 'order.cancel',
          targetType: 'order',
          targetId: id,
          payload: { from: order.status, reason: dto.reason, comment: dto.comment ?? null },
        },
      });
      const prepared = await this.refunds.prepareFull(tx, id, 'admin_cancelled');
      return { refund: prepared, offeredTo: pending.map((offer) => offer.courierId) };
    });
    await this.realtime.orderChanged(id);
    for (const courierId of new Set([order.courierId, ...offeredTo])) {
      if (courierId) this.realtime.courierChanged(courierId);
    }
    if (refund) await this.refunds.send(refund);
    return this.details(id);
  }

  async list(query: ListAdminOrdersDto): Promise<CursorPage<AdminOrderRow>> {
    const rows = await this.prisma.order.findMany({
      where: { AND: [this.filters(query), afterCursor(query.cursor)] },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      select: ROW_SELECT,
    });
    const page = toCursorPage(rows, query.limit);
    const now = new Date();
    return { items: page.items.map((order) => this.toRow(order, now)), nextCursor: page.nextCursor };
  }

  async details(id: string): Promise<AdminOrderDetails> {
    const view = await this.orders.findVisible(ADMIN_VIEWER, id);
    const order = await this.prisma.order.findUniqueOrThrow({
      where: { id },
      select: {
        client: { select: CONTACT_SELECT },
        courier: { select: CONTACT_SELECT },
        history: { orderBy: { id: 'asc' } },
        payments: { orderBy: { createdAt: 'asc' } },
        refunds: { orderBy: { createdAt: 'asc' } },
      },
    });
    return {
      ...view,
      history: order.history.map((row) => ({
        id: String(row.id),
        from: row.from,
        to: row.to,
        actorRole: row.actorRole,
        reason: row.reason,
        comment: row.comment,
        createdAt: row.createdAt.toISOString(),
      })),
      payments: order.payments.map((row) => ({
        type: row.type,
        amount: row.amount,
        status: row.status,
        createdAt: row.createdAt.toISOString(),
      })),
      refunds: order.refunds.map((row) => ({
        amount: row.amount,
        reason: row.reason,
        status: row.status,
        createdAt: row.createdAt.toISOString(),
      })),
      contacts: { client: order.client, courier: order.courier },
    };
  }

  private filters(query: ListAdminOrdersDto): Prisma.OrderWhereInput {
    const where: Prisma.OrderWhereInput = {};
    if (query.status) where.status = { in: query.status };
    if (query.restaurantId) where.restaurantId = query.restaurantId;
    const q = query.q?.trim();
    if (q) {
      where.OR = /^\d+$/.test(q)
        ? [{ number: Number(q) }]
        : [{ client: { email: { contains: q, mode: 'insensitive' } } }];
    }
    if (query.from || query.to) {
      where.createdAt = {
        ...(query.from && { gte: kyivDayStart(query.from) }),
        ...(query.to && { lt: new Date(kyivDayStart(query.to).getTime() + DAY_MS) }),
      };
    }
    return where;
  }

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
