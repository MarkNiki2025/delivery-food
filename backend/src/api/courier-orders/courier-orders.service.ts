import { HttpStatus, Injectable } from '@nestjs/common';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { DispatchService } from '@/api/dispatch/dispatch.service.js';
import { transition } from '@/api/orders/order-state-machine.js';
import { OrdersService } from '@/api/orders/orders.service.js';
import type { OrderView } from '@/api/orders/orders.types.js';
import { AppException } from '@/common/errors/app.exception.js';
import { courierEarning } from '@/common/utils/courier-earning.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import { RedisService } from '@/infra/redis/redis.service.js';

@Injectable()
export class CourierOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly orders: OrdersService,
    private readonly dispatch: DispatchService,
  ) {}

  async accept(user: AuthUser, offerId: string): Promise<OrderView> {
    const offer = await this.prisma.deliveryOffer.findFirst({
      where: { id: offerId, courierId: user.id },
      select: { orderId: true, order: { select: { distanceM: true } } },
    });
    if (!offer) throw new AppException('OFFER_NOT_AVAILABLE', HttpStatus.CONFLICT);
    const { orderId } = offer;
    const earning = courierEarning(offer.order.distanceM);
    await this.prisma.$transaction(async (tx) => {
      const offers = await tx.$executeRaw`
        UPDATE "DeliveryOffer" SET status = 'ACCEPTED'
        WHERE id = ${offerId} AND "courierId" = ${user.id} AND status = 'PENDING' AND "expiresAt" > now()`;
      if (offers === 0) throw new AppException('OFFER_NOT_AVAILABLE', HttpStatus.CONFLICT);
      const couriers = await tx.$executeRaw`
        UPDATE "CourierProfile" SET "activeOrderId" = ${orderId}, "updatedAt" = now()
        WHERE "userId" = ${user.id} AND "activeOrderId" IS NULL`;
      if (couriers === 0) throw new AppException('COURIER_BUSY', HttpStatus.CONFLICT);
      const orders = await tx.$executeRaw`
        UPDATE "Order"
        SET "courierId" = ${user.id}, "courierEarning" = COALESCE("courierEarning", ${earning}),
            "assignedAt" = now(), "updatedAt" = now()
        WHERE id = ${orderId} AND "courierId" IS NULL AND status IN ('PREPARING', 'READY')`;
      if (orders === 0) throw new AppException('ORDER_ALREADY_ASSIGNED', HttpStatus.CONFLICT);
    });
    return this.orders.findVisible(user, orderId);
  }

  async decline(user: AuthUser, offerId: string): Promise<void> {
    const declined = await this.prisma.deliveryOffer.updateMany({
      where: { id: offerId, courierId: user.id, status: 'PENDING' },
      data: { status: 'DECLINED' },
    });
    if (declined.count === 0) throw new AppException('OFFER_NOT_AVAILABLE', HttpStatus.CONFLICT);
    await this.dispatch.trigger();
  }

  async pickUp(user: AuthUser, orderId: string): Promise<OrderView> {
    await this.ownOrder(user, orderId);
    await this.prisma.$transaction(async (tx) => {
      await transition(tx, { orderId, from: 'READY', to: 'PICKED_UP', actor: 'COURIER', actorId: user.id });
      await tx.order.update({ where: { id: orderId }, data: { pickedUpAt: new Date() } });
    });
    return this.orders.findVisible(user, orderId);
  }

  async deliver(user: AuthUser, orderId: string): Promise<OrderView> {
    await this.ownOrder(user, orderId);
    await this.prisma.$transaction(async (tx) => {
      await transition(tx, { orderId, from: 'PICKED_UP', to: 'DELIVERED', actor: 'COURIER', actorId: user.id });
      await tx.order.update({ where: { id: orderId }, data: { deliveredAt: new Date() } });
      await tx.courierProfile.updateMany({
        where: { userId: user.id, activeOrderId: orderId },
        data: { activeOrderId: null },
      });
    });
    await this.redis.client.del(`order:${orderId}:track`);
    return this.orders.findVisible(user, orderId);
  }

  private async ownOrder(user: AuthUser, orderId: string): Promise<void> {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, courierId: user.id }, select: { id: true } });
    if (!order) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
  }
}
