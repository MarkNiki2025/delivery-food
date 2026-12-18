import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import { CourierShiftService } from '@/api/courier-shift/courier-shift.service.js';
import { RealtimeService } from '@/api/realtime/realtime.service.js';
import { courierEarning } from '@/common/utils/courier-earning.js';
import { Prisma } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';

export const DISPATCH_QUEUE = 'dispatch';

const SEARCH_RADIUS_M = 5000;
const OFFER_TTL_MS = 30_000;
const STALE_COURIER_MS = 60_000;
const SWEEP_BATCH = 50;

type WaitingOrder = { id: string; distanceM: number; restaurant: { lat: number; lng: number } };

@Injectable()
export class DispatchService {
  private readonly logger = new Logger(DispatchService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly shift: CourierShiftService,
    private readonly config: ConfigService,
    private readonly realtime: RealtimeService,
    @InjectQueue(DISPATCH_QUEUE) private readonly queue: Queue,
  ) {}

  async trigger(): Promise<void> {
    if (!this.config.get<boolean>('DISPATCH_JOBS_ENABLED')) return;
    await this.queue.add('sweep', {}, { removeOnComplete: true, removeOnFail: true });
  }

  async sweep(): Promise<void> {
    const expired = await this.prisma.deliveryOffer.findMany({
      where: { status: 'PENDING', expiresAt: { lte: new Date() } },
      select: { id: true, courierId: true },
    });
    if (expired.length > 0) {
      await this.prisma.deliveryOffer.updateMany({
        where: { id: { in: expired.map((offer) => offer.id) }, status: 'PENDING' },
        data: { status: 'EXPIRED' },
      });
      for (const offer of expired) this.realtime.courierChanged(offer.courierId);
    }
    await this.shift.dropStale(STALE_COURIER_MS);
    const orders = await this.prisma.order.findMany({
      where: {
        status: { in: ['PREPARING', 'READY'] },
        courierId: null,
        offers: { none: { status: 'PENDING' } },
      },
      orderBy: { dispatchStartedAt: 'asc' },
      take: SWEEP_BATCH,
      select: { id: true, distanceM: true, restaurant: { select: { lat: true, lng: true } } },
    });
    for (const order of orders) await this.offerOrder(order);
  }

  private async offerOrder(order: WaitingOrder): Promise<void> {
    const nearby = await this.shift.nearby(order.restaurant, SEARCH_RADIUS_M);
    if (nearby.length === 0) return;
    const free = await this.prisma.courierProfile.findMany({
      where: {
        userId: { in: nearby.map((courier) => courier.courierId) },
        isOnline: true,
        activeOrderId: null,
        user: {
          deliveryOffers: {
            none: { OR: [{ status: 'PENDING' }, { orderId: order.id, status: { in: ['DECLINED', 'EXPIRED'] } }] },
          },
        },
      },
      select: { userId: true },
    });
    const freeIds = new Set(free.map((profile) => profile.userId));
    const candidate = nearby.find((courier) => freeIds.has(courier.courierId));
    if (!candidate) return;
    try {
      await this.prisma.$transaction([
        this.prisma.deliveryOffer.create({
          data: { orderId: order.id, courierId: candidate.courierId, expiresAt: new Date(Date.now() + OFFER_TTL_MS) },
        }),
        this.prisma.order.update({
          where: { id: order.id },
          data: { courierEarning: courierEarning(order.distanceM) },
        }),
      ]);
      this.realtime.courierChanged(candidate.courierId);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return;
      this.logger.error(`Offer for order ${order.id} failed: ${String(error)}`);
    }
  }
}
