import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { transition } from '@/api/orders/order-state-machine.js';
import type { OrderView } from '@/api/orders/orders.types.js';
import { DispatchService } from '@/api/dispatch/dispatch.service.js';
import { OrdersService } from '@/api/orders/orders.service.js';
import { PromoCodesService } from '@/api/promo-codes/promo-codes.service.js';
import { RealtimeService } from '@/api/realtime/realtime.service.js';
import { RefundsService } from '@/api/refunds/refunds.service.js';
import { AppException } from '@/common/errors/app.exception.js';
import { afterCursor, type CursorPage, toCursorPage } from '@/common/pagination/cursor.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import type { ListCabinetOrdersDto } from './dto/list-cabinet-orders.dto.js';
import type { RejectOrderDto } from './dto/reject-order.dto.js';

@Injectable()
export class CabinetOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly orders: OrdersService,
    private readonly refunds: RefundsService,
    private readonly promoCodes: PromoCodesService,
    private readonly dispatch: DispatchService,
    private readonly realtime: RealtimeService,
  ) {}

  async list(user: AuthUser, query: ListCabinetOrdersDto): Promise<CursorPage<OrderView>> {
    const restaurant = await this.prisma.restaurant.findUnique({ where: { ownerId: user.id }, select: { id: true } });
    if (!restaurant) return { items: [], nextCursor: null };
    const rows = await this.prisma.order.findMany({
      where: {
        restaurantId: restaurant.id,
        status: query.status ? { in: query.status } : { not: 'CREATED' },
        ...afterCursor(query.cursor),
      },
      select: { id: true, createdAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
    });
    const page = toCursorPage(rows, query.limit);
    const items = await Promise.all(page.items.map((row) => this.orders.findVisible(user, row.id)));
    return { items, nextCursor: page.nextCursor };
  }

  async accept(user: AuthUser, id: string): Promise<OrderView> {
    await this.ownOrder(user, id);
    await this.prisma.$transaction(async (tx) => {
      await transition(tx, { orderId: id, from: 'PAID', to: 'ACCEPTED', actor: 'RESTAURANT', actorId: user.id });
      await transition(tx, { orderId: id, from: 'ACCEPTED', to: 'PREPARING', actor: 'SYSTEM' });
      await tx.order.update({ where: { id }, data: { dispatchStartedAt: new Date() } });
    });
    await this.realtime.orderChanged(id);
    await this.dispatch.trigger();
    return this.orders.findVisible(user, id);
  }

  async reject(user: AuthUser, id: string, dto: RejectOrderDto): Promise<OrderView> {
    await this.ownOrder(user, id);
    const refund = await this.prisma.$transaction(async (tx) => {
      await transition(tx, {
        orderId: id,
        from: 'PAID',
        to: 'REJECTED',
        actor: 'RESTAURANT',
        actorId: user.id,
        reason: dto.reason,
        comment: dto.comment,
      });
      await this.promoCodes.release(tx, id);
      return this.refunds.prepareFull(tx, id, 'restaurant_rejected');
    });
    await this.realtime.orderChanged(id);
    if (refund) await this.refunds.send(refund);
    return this.orders.findVisible(user, id);
  }

  async ready(user: AuthUser, id: string): Promise<OrderView> {
    await this.ownOrder(user, id);
    await this.prisma.$transaction((tx) =>
      transition(tx, { orderId: id, from: 'PREPARING', to: 'READY', actor: 'RESTAURANT', actorId: user.id }),
    );
    await this.realtime.orderChanged(id);
    return this.orders.findVisible(user, id);
  }

  private async ownOrder(user: AuthUser, id: string): Promise<void> {
    const order = await this.prisma.order.findFirst({
      where: { id, restaurant: { ownerId: user.id } },
      select: { id: true },
    });
    if (!order) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
  }
}
