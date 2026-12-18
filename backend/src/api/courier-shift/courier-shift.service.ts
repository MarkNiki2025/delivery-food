import { HttpStatus, Injectable } from '@nestjs/common';
import { RealtimeService } from '@/api/realtime/realtime.service.js';
import { AppException } from '@/common/errors/app.exception.js';
import { travelMinutes } from '@/common/utils/delivery.js';
import { haversineMeters } from '@/common/utils/geo.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import { RedisService } from '@/infra/redis/redis.service.js';
import type { NearbyCourier, Point } from './courier-shift.types.js';

const ONLINE_KEY = 'couriers:online';
const LAST_SEEN_KEY = 'couriers:last-seen';
const LOCATION_THROTTLE_MS = 2000;
const TRACK_LIMIT = 500;
const TRACK_TTL_S = 24 * 60 * 60;

@Injectable()
export class CourierShiftService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly realtime: RealtimeService,
  ) {}

  async goOnline(courierId: string): Promise<void> {
    await this.prisma.courierProfile.update({ where: { userId: courierId }, data: { isOnline: true } });
  }

  async goOffline(courierId: string): Promise<void> {
    const updated = await this.prisma.courierProfile.updateMany({
      where: { userId: courierId, activeOrderId: null },
      data: { isOnline: false },
    });
    if (updated.count === 0) throw new AppException('COURIER_HAS_ACTIVE_ORDER', HttpStatus.CONFLICT);
    await this.forget([courierId]);
  }

  async updateLocation(courierId: string, point: Point): Promise<boolean> {
    const profile = await this.prisma.courierProfile.findUniqueOrThrow({ where: { userId: courierId } });
    if (!profile.isOnline) throw new AppException('COURIER_OFFLINE', HttpStatus.CONFLICT);
    const accepted = await this.redis.client.set(`courier:${courierId}:loc-throttle`, '1', 'PX', LOCATION_THROTTLE_MS, 'NX');
    if (!accepted) return false;
    const now = Date.now();
    const pipeline = this.redis.client
      .multi()
      .geoadd(ONLINE_KEY, point.lng, point.lat, courierId)
      .zadd(LAST_SEEN_KEY, now, courierId);
    if (profile.activeOrderId) {
      const track = `order:${profile.activeOrderId}:track`;
      pipeline
        .rpush(track, `${point.lng},${point.lat},${now}`)
        .ltrim(track, -TRACK_LIMIT, -1)
        .expire(track, TRACK_TTL_S);
    }
    await pipeline.exec();
    if (profile.activeOrderId) await this.announce(profile.activeOrderId, point, now);
    return true;
  }

  private async announce(orderId: string, point: Point, at: number): Promise<void> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { status: true, lat: true, lng: true },
    });
    if (!order) return;
    const etaMinutes = order.status === 'PICKED_UP' ? travelMinutes(haversineMeters(point, order)) : null;
    this.realtime.courierLocation({ orderId, ...point, etaMinutes, at: new Date(at).toISOString() });
  }

  async position(courierId: string): Promise<Point | null> {
    const [coords] = await this.redis.client.geopos(ONLINE_KEY, courierId);
    if (!coords) return null;
    const [lng, lat] = coords;
    return { lat: Number(lat), lng: Number(lng) };
  }

  async nearby(point: Point, radiusM: number): Promise<NearbyCourier[]> {
    const rows = (await this.redis.client.geosearch(
      ONLINE_KEY,
      'FROMLONLAT',
      point.lng,
      point.lat,
      'BYRADIUS',
      radiusM,
      'm',
      'ASC',
      'WITHDIST',
    )) as [string, string][];
    return rows.map(([courierId, distance]) => ({ courierId, distanceM: Math.round(Number(distance)) }));
  }

  async dropStale(olderThanMs: number): Promise<string[]> {
    const stale = await this.redis.client.zrangebyscore(LAST_SEEN_KEY, 0, Date.now() - olderThanMs);
    if (stale.length === 0) return [];
    const idle = await this.prisma.courierProfile.findMany({
      where: { userId: { in: stale }, activeOrderId: null },
      select: { userId: true },
    });
    const idleIds = idle.map((profile) => profile.userId);
    if (idleIds.length === 0) return [];
    await this.prisma.courierProfile.updateMany({
      where: { userId: { in: idleIds }, activeOrderId: null },
      data: { isOnline: false },
    });
    await this.forget(idleIds);
    return idleIds;
  }

  private async forget(courierIds: string[]): Promise<void> {
    await this.redis.client
      .multi()
      .zrem(ONLINE_KEY, ...courierIds)
      .zrem(LAST_SEEN_KEY, ...courierIds)
      .exec();
  }
}
