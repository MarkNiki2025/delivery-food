import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '@/common/errors/app.exception.js';
import type { CursorPage } from '@/common/pagination/cursor.js';
import { deliveryFee, etaRange } from '@/common/utils/delivery.js';
import type { GeoPoint } from '@/common/utils/geo.js';
import { Prisma } from '@/generated/prisma/client.js';
import type { Cuisine } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import { decodeRestaurantsCursor, encodeRestaurantsCursor } from './restaurants-cursor.js';
import { RestaurantsQueryDto } from './dto/restaurants-query.dto.js';
import { PointQueryDto } from './dto/point-query.dto.js';
import { closesAtLocal, type HoursRow, isOpenAt } from './opening-hours.js';
import type { RestaurantCard, RestaurantsSort, RestaurantDetails } from './restaurants.types.js';

type CardRow = {
  id: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  cuisine: Cuisine;
  ratingAvg: number;
  ratingCount: number;
  timezone: string;
  isAcceptingOrders: boolean;
  avgPrepMinutes: number;
  deliveryBaseFee: number;
  deliveryPerKmFee: number;
  deliveryRadiusM: number;
  distanceM: number | null;
};

const MINUTES_PER_DAY = 1440;

@Injectable()
export class RestaurantsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: RestaurantsQueryDto): Promise<CursorPage<RestaurantCard>> {
    const point = toPoint(query);
    const sort: RestaurantsSort = query.sort ?? (point ? 'distance' : 'rating');
    if (!point && (sort === 'distance' || query.maxEta !== undefined)) {
      throw new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, {
        lat: ['lat and lng are required for distance sort and maxEta'],
      });
    }
    const cursor = query.cursor
      ? decodeRestaurantsCursor(query.cursor, { sort, lat: point?.lat, lng: point?.lng })
      : undefined;
    const now = new Date();

    const filters: Prisma.Sql[] = [];
    if (point) filters.push(Prisma.sql`ST_DWithin(r.location, ${geography(point)}, r."deliveryRadiusM")`);
    if (query.cuisine) filters.push(Prisma.sql`r.cuisine = ${query.cuisine}::"Cuisine"`);
    if (query.q) filters.push(searchFilter(query.q));
    if (query.openNow === 'true') filters.push(openNowFilter(now));

    const outer: Prisma.Sql[] = [];
    if (query.maxEta !== undefined) {
      outer.push(
        Prisma.sql`c."avgPrepMinutes" + ceil((c."distanceM"::float8 * 1.3::float8) / (25000::float8 / 60::float8)) <= ${query.maxEta}`,
      );
    }
    if (cursor && sort === 'distance') {
      outer.push(Prisma.sql`(c."distanceM", c.id) > (${cursor.key}, ${cursor.id})`);
    }
    if (cursor && sort === 'rating') {
      outer.push(
        Prisma.sql`(c."ratingAvg" < ${cursor.key} OR (c."ratingAvg" = ${cursor.key} AND c.id > ${cursor.id}))`,
      );
    }

    const distance = point ? Prisma.sql`round(ST_Distance(r.location, ${geography(point)}))::int` : Prisma.sql`NULL::int`;
    const orderBy = sort === 'distance' ? Prisma.sql`c."distanceM" ASC, c.id ASC` : Prisma.sql`c."ratingAvg" DESC, c.id ASC`;

    const rows = await this.prisma.$queryRaw<CardRow[]>`
      SELECT * FROM (
        SELECT r.id, r.slug, r.name, r."imageUrl", r.cuisine, r."ratingAvg", r."ratingCount", r.timezone, r."isAcceptingOrders",
               r."avgPrepMinutes", r."deliveryBaseFee", r."deliveryPerKmFee", r."deliveryRadiusM",
               ${distance} AS "distanceM"
        FROM "Restaurant" r
        ${where(filters)}
      ) c
      ${where(outer)}
      ORDER BY ${orderBy}
      LIMIT ${query.limit + 1}`;

    const items = rows.slice(0, query.limit);
    const hours = await this.hoursFor(items.map((row) => row.id));
    const last = items[items.length - 1];
    const nextCursor =
      rows.length > query.limit && last
        ? encodeRestaurantsCursor({
            sort,
            key: sort === 'distance' ? (last.distanceM ?? 0) : last.ratingAvg,
            id: last.id,
            lat: point?.lat,
            lng: point?.lng,
          })
        : null;

    return { items: items.map((row) => toCard(row, hours.get(row.id) ?? [], now)), nextCursor };
  }

  async details(slug: string, query: PointQueryDto): Promise<RestaurantDetails> {
    const restaurant = await this.prisma.restaurant.findUnique({
      where: { slug },
      include: {
        openingHours: { orderBy: [{ weekday: 'asc' }, { opensAtMin: 'asc' }] },
        categories: {
          orderBy: { sortOrder: 'asc' },
          include: {
            items: {
              orderBy: { sortOrder: 'asc' },
              include: {
                optionGroups: {
                  orderBy: { sortOrder: 'asc' },
                  include: { options: { orderBy: { sortOrder: 'asc' } } },
                },
              },
            },
          },
        },
      },
    });
    if (!restaurant) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);

    const point = toPoint(query);
    const distanceM = point ? await this.distanceTo(restaurant.id, point) : null;
    const now = new Date();
    const hours: HoursRow[] = restaurant.openingHours.map(({ weekday, opensAtMin, closesAtMin }) => ({
      weekday,
      opensAtMin,
      closesAtMin,
    }));

    return {
      ...toCard({ ...restaurant, distanceM }, hours, now),
      description: restaurant.description,
      addressText: restaurant.addressText,
      lat: restaurant.lat,
      lng: restaurant.lng,
      deliveryRadiusM: restaurant.deliveryRadiusM,
      closesAt: closesAtLocal(hours, restaurant.timezone, now),
      openingHours: hours,
      categories: restaurant.categories.map((category) => ({
        id: category.id,
        name: category.name,
        items: category.items.map((item) => ({
          id: item.id,
          name: item.name,
          description: item.description,
          price: item.price,
          imageUrl: item.imageUrl,
          isAvailable: item.isAvailable,
          optionGroups: item.optionGroups.map((group) => ({
            id: group.id,
            name: group.name,
            isRequired: group.isRequired,
            minSelect: group.minSelect,
            maxSelect: group.maxSelect,
            options: group.options.map((option) => ({
              id: option.id,
              name: option.name,
              priceDelta: option.priceDelta,
            })),
          })),
        })),
      })),
    };
  }

  private async hoursFor(restaurantIds: string[]): Promise<Map<string, HoursRow[]>> {
    const rows = await this.prisma.openingHours.findMany({ where: { restaurantId: { in: restaurantIds } } });
    const byRestaurant = new Map<string, HoursRow[]>();
    for (const { restaurantId, weekday, opensAtMin, closesAtMin } of rows) {
      byRestaurant.set(restaurantId, [...(byRestaurant.get(restaurantId) ?? []), { weekday, opensAtMin, closesAtMin }]);
    }
    return byRestaurant;
  }

  private async distanceTo(restaurantId: string, point: GeoPoint): Promise<number> {
    const [row] = await this.prisma.$queryRaw<{ distanceM: number }[]>`
      SELECT round(ST_Distance(location, ${geography(point)}))::int AS "distanceM"
      FROM "Restaurant" WHERE id = ${restaurantId}`;
    return row.distanceM;
  }
}

function toPoint(query: PointQueryDto): GeoPoint | null {
  return query.lat !== undefined && query.lng !== undefined ? { lat: query.lat, lng: query.lng } : null;
}

function geography(point: GeoPoint): Prisma.Sql {
  return Prisma.sql`ST_SetSRID(ST_MakePoint(${point.lng}, ${point.lat}), 4326)::geography`;
}

function where(conditions: Prisma.Sql[]): Prisma.Sql {
  return conditions.length > 0 ? Prisma.sql`WHERE ${Prisma.join(conditions, ' AND ')}` : Prisma.empty;
}

function searchFilter(q: string): Prisma.Sql {
  const pattern = `%${q.trim().replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
  return Prisma.sql`(r.name ILIKE ${pattern} OR EXISTS (
    SELECT 1 FROM "MenuItem" m WHERE m."restaurantId" = r.id AND m.name ILIKE ${pattern}))`;
}

function openNowFilter(now: Date): Prisma.Sql {
  return Prisma.sql`EXISTS (
    SELECT 1
    FROM "OpeningHours" h,
         LATERAL (SELECT (${now}::timestamptz AT TIME ZONE r.timezone) AS local) t,
         LATERAL (SELECT EXTRACT(ISODOW FROM t.local)::int AS weekday,
                         (EXTRACT(HOUR FROM t.local) * 60 + EXTRACT(MINUTE FROM t.local))::int AS minute) l
    WHERE h."restaurantId" = r.id
      AND ((h.weekday = l.weekday AND h."opensAtMin" <= l.minute AND l.minute < h."closesAtMin")
        OR (h.weekday = (l.weekday + 5) % 7 + 1 AND l.minute + ${MINUTES_PER_DAY} < h."closesAtMin")))`;
}

function toCard(row: CardRow, hours: HoursRow[], now: Date): RestaurantCard {
  const delivers = row.distanceM !== null && row.distanceM <= row.deliveryRadiusM;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    imageUrl: row.imageUrl,
    cuisine: row.cuisine,
    ratingAvg: row.ratingAvg,
    ratingCount: row.ratingCount,
    isOpen: isOpenAt(hours, row.timezone, now),
    isAcceptingOrders: row.isAcceptingOrders,
    distanceM: row.distanceM,
    deliveryFee: delivers ? deliveryFee(row.distanceM!, row.deliveryBaseFee, row.deliveryPerKmFee) : null,
    eta: delivers ? etaRange(row.avgPrepMinutes, row.distanceM!) : null,
  };
}
