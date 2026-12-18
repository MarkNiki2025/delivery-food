import { Injectable } from '@nestjs/common';
import { Prisma } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import type { AdminStatsView } from './admin-stats.types.js';

type Totals = { revenue: number; orders: number; refunded: number; all: number; cancelled: number };

const TOP_RESTAURANTS = 10;

@Injectable()
export class AdminStatsService {
  constructor(private readonly prisma: PrismaService) {}

  async stats(days: number): Promise<AdminStatsView> {
    const paid = Prisma.sql`
      WITH bounds AS (
        SELECT date_trunc('day', now() AT TIME ZONE 'Europe/Kyiv') - (${days}::int - 1) * interval '1 day'
          AS start_local
      ),
      paid AS (
        SELECT o.*, (o."paidAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Kyiv') AS paid_local,
               o.status NOT IN ('CANCELLED', 'REJECTED') AS counted
        FROM "Order" o, bounds
        WHERE o."paidAt" IS NOT NULL
          AND (o."paidAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Kyiv') >= bounds.start_local
      )`;
    const [[totals], daily, byRestaurant, byHour] = await Promise.all([
      this.prisma.$queryRaw<Totals[]>`
        ${paid}
        SELECT COALESCE(SUM(total - "refundedTotal") FILTER (WHERE counted), 0)::int AS revenue,
               COUNT(*) FILTER (WHERE counted)::int AS orders,
               COALESCE(SUM("refundedTotal"), 0)::int AS refunded,
               COUNT(*)::int AS all,
               COUNT(*) FILTER (WHERE NOT counted)::int AS cancelled
        FROM paid`,
      this.prisma.$queryRaw<AdminStatsView['daily']>`
        ${paid}
        SELECT to_char(day, 'YYYY-MM-DD') AS date,
               COALESCE(SUM(p.total - p."refundedTotal") FILTER (WHERE p.counted), 0)::int AS revenue,
               COUNT(p.id) FILTER (WHERE p.counted)::int AS orders
        FROM bounds,
             generate_series(
               bounds.start_local, date_trunc('day', now() AT TIME ZONE 'Europe/Kyiv'), interval '1 day'
             ) AS day
        LEFT JOIN paid p ON date_trunc('day', p.paid_local) = day
        GROUP BY day
        ORDER BY day`,
      this.prisma.$queryRaw<AdminStatsView['byRestaurant']>`
        ${paid}
        SELECT r.id AS "restaurantId", r.name,
               SUM(p.total - p."refundedTotal")::int AS revenue, COUNT(*)::int AS orders
        FROM paid p JOIN "Restaurant" r ON r.id = p."restaurantId"
        WHERE p.counted
        GROUP BY r.id, r.name
        ORDER BY revenue DESC, r.name
        LIMIT ${TOP_RESTAURANTS}`,
      this.prisma.$queryRaw<AdminStatsView['byHour']>`
        ${paid}
        SELECT hour::int AS hour, COUNT(p.id) FILTER (WHERE p.counted)::int AS orders
        FROM generate_series(0, 23) AS hour
        LEFT JOIN paid p ON EXTRACT(HOUR FROM p.paid_local) = hour
        GROUP BY hour
        ORDER BY hour`,
    ]);
    return {
      totals: {
        revenue: totals.revenue,
        orders: totals.orders,
        avgCheck: totals.orders > 0 ? Math.round(totals.revenue / totals.orders) : 0,
        refunded: totals.refunded,
        cancelRate: totals.all > 0 ? totals.cancelled / totals.all : 0,
      },
      daily,
      byRestaurant,
      byHour,
    };
  }
}
