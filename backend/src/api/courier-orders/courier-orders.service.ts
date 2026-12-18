import { TZDate } from '@date-fns/tz';
import { HttpStatus, Injectable } from '@nestjs/common';
import { startOfDay, startOfWeek } from 'date-fns';
import type { AuthUser } from '@/api/auth/auth.types.js';
import { CourierShiftService } from '@/api/courier-shift/courier-shift.service.js';
import { DispatchService } from '@/api/dispatch/dispatch.service.js';
import { transition } from '@/api/orders/order-state-machine.js';
import { OrdersService } from '@/api/orders/orders.service.js';
import type { OrderView } from '@/api/orders/orders.types.js';
import { RealtimeService } from '@/api/realtime/realtime.service.js';
import { AppException } from '@/common/errors/app.exception.js';
import { courierEarning } from '@/common/utils/courier-earning.js';
import { haversineMeters } from '@/common/utils/geo.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import { RedisService } from '@/infra/redis/redis.service.js';
import type { CourierEarningsView, CourierMeView } from './courier-orders.types.js';

const KYIV = 'Europe/Kyiv';
const RECENT_DELIVERIES = 20;

@Injectable()
export class CourierOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly orders: OrdersService,
    private readonly dispatch: DispatchService,
    private readonly shift: CourierShiftService,
    private readonly realtime: RealtimeService,
  ) {}

  async earnings(user: AuthUser): Promise<CourierEarningsView> {
    const now = new TZDate(Date.now(), KYIV);
    const todayStart = startOfDay(now);
    const weekStart = startOfWeek(now, { weekStartsOn: 1 });
    const deliveredSince = (from: Date | undefined, take?: number) =>
      this.prisma.order.findMany({
        where: { courierId: user.id, status: 'DELIVERED', ...(from && { deliveredAt: { gte: from } }) },
        orderBy: [{ deliveredAt: 'desc' }, { id: 'desc' }],
        take,
        select: {
          id: true,
          number: true,
          deliveredAt: true,
          courierEarning: true,
          payments: { where: { type: 'TIP', status: 'SUCCEEDED' }, select: { amount: true } },
        },
      });
    const [profile, week, recent] = await Promise.all([
      this.prisma.courierProfile.findUniqueOrThrow({ where: { userId: user.id }, select: { balance: true } }),
      deliveredSince(weekStart),
      deliveredSince(undefined, RECENT_DELIVERIES),
    ]);
    const tipOf = (order: { payments: { amount: number }[] }) =>
      order.payments.reduce((sum, payment) => sum + payment.amount, 0);
    const sum = (orders: typeof week): CourierEarningsView['today'] => ({
      earnings: orders.reduce((total, order) => total + (order.courierEarning ?? 0), 0),
      tips: orders.reduce((total, order) => total + tipOf(order), 0),
      deliveries: orders.length,
    });
    return {
      balance: profile.balance,
      today: sum(week.filter((order) => order.deliveredAt && order.deliveredAt >= todayStart)),
      week: sum(week),
      recent: recent.map(({ id, payments, courierEarning, deliveredAt, ...order }) => ({
        ...order,
        orderId: id,
        deliveredAt: (deliveredAt ?? new Date()).toISOString(),
        earning: courierEarning ?? 0,
        tip: tipOf({ payments }),
      })),
    };
  }

  async me(user: AuthUser): Promise<CourierMeView> {
    const profile = await this.prisma.courierProfile.findUniqueOrThrow({ where: { userId: user.id } });
    const position = await this.shift.position(user.id);
    const offer = await this.prisma.deliveryOffer.findFirst({
      where: { courierId: user.id, status: 'PENDING', expiresAt: { gt: new Date() } },
      select: {
        id: true,
        expiresAt: true,
        order: {
          select: {
            id: true,
            number: true,
            addressText: true,
            lat: true,
            lng: true,
            distanceM: true,
            courierEarning: true,
            restaurant: { select: { name: true, addressText: true, lat: true, lng: true } },
          },
        },
      },
    });
    return {
      isOnline: profile.isOnline,
      position,
      offer: offer && {
        id: offer.id,
        expiresAt: offer.expiresAt,
        order: { ...offer.order, pickupDistanceM: position && haversineMeters(position, offer.order.restaurant) },
      },
      activeOrder: profile.activeOrderId ? await this.orders.findVisible(user, profile.activeOrderId) : null,
    };
  }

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
        WHERE "userId" = ${user.id} AND "activeOrderId" IS NULL AND "isOnline" = true`;
      if (couriers === 0) {
        const profile = await tx.courierProfile.findUnique({
          where: { userId: user.id },
          select: { isOnline: true },
        });
        if (!profile?.isOnline) throw new AppException('COURIER_OFFLINE', HttpStatus.CONFLICT);
        throw new AppException('COURIER_BUSY', HttpStatus.CONFLICT);
      }
      const orders = await tx.$executeRaw`
        UPDATE "Order"
        SET "courierId" = ${user.id}, "courierEarning" = COALESCE("courierEarning", ${earning}),
            "assignedAt" = now(), "updatedAt" = now()
        WHERE id = ${orderId} AND "courierId" IS NULL AND status IN ('PREPARING', 'READY')`;
      if (orders === 0) throw new AppException('ORDER_ALREADY_ASSIGNED', HttpStatus.CONFLICT);
    });
    await this.realtime.orderChanged(orderId);
    this.realtime.courierChanged(user.id);
    return this.orders.findVisible(user, orderId);
  }

  async decline(user: AuthUser, offerId: string): Promise<void> {
    const declined = await this.prisma.deliveryOffer.updateMany({
      where: { id: offerId, courierId: user.id, status: 'PENDING' },
      data: { status: 'DECLINED' },
    });
    if (declined.count === 0) throw new AppException('OFFER_NOT_AVAILABLE', HttpStatus.CONFLICT);
    this.realtime.courierChanged(user.id);
    await this.dispatch.trigger();
  }

  async pickUp(user: AuthUser, orderId: string): Promise<OrderView> {
    await this.ownOrder(user, orderId);
    await this.prisma.$transaction(async (tx) => {
      await transition(tx, { orderId, from: 'READY', to: 'PICKED_UP', actor: 'COURIER', actorId: user.id });
      await tx.order.update({ where: { id: orderId }, data: { pickedUpAt: new Date() } });
    });
    await this.realtime.orderChanged(orderId);
    return this.orders.findVisible(user, orderId);
  }

  async deliver(user: AuthUser, orderId: string): Promise<OrderView> {
    await this.ownOrder(user, orderId);
    await this.prisma.$transaction(async (tx) => {
      await transition(tx, { orderId, from: 'PICKED_UP', to: 'DELIVERED', actor: 'COURIER', actorId: user.id });
      const delivered = await tx.order.update({
        where: { id: orderId },
        data: { deliveredAt: new Date() },
        select: { courierEarning: true },
      });
      await tx.courierProfile.update({
        where: { userId: user.id },
        data: { balance: { increment: delivered.courierEarning ?? 0 } },
      });
      await tx.courierProfile.updateMany({
        where: { userId: user.id, activeOrderId: orderId },
        data: { activeOrderId: null },
      });
    });
    await this.redis.client.del(`order:${orderId}:track`);
    await this.realtime.orderChanged(orderId);
    return this.orders.findVisible(user, orderId);
  }

  private async ownOrder(user: AuthUser, orderId: string): Promise<void> {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, courierId: user.id }, select: { id: true } });
    if (!order) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
  }
}
