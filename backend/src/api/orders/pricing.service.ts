import { HttpStatus, Injectable } from '@nestjs/common';
import { evaluatePromo, normalizePromoCode } from '@/api/promo-codes/promo-rules.js';
import { isOpenAt } from '@/api/restaurants/opening-hours.js';
import { AppException } from '@/common/errors/app.exception.js';
import { deliveryFee, travelMinutes } from '@/common/utils/delivery.js';
import type { Prisma } from '@/generated/prisma/client.js';
import { PrismaService } from '@/infra/prisma/prisma.service.js';
import { QuoteDto } from './dto/quote.dto.js';
import type { Quote, QuotePromo } from './orders.types.js';
import { type MenuItemForPricing, priceLines } from './pricing.js';

type Db = PrismaService | Prisma.TransactionClient;

@Injectable()
export class PricingService {
  constructor(private readonly prisma: PrismaService) {}

  async quote(userId: string, dto: QuoteDto, db: Db = this.prisma): Promise<Quote> {
    const restaurant = await db.restaurant.findUnique({
      where: { id: dto.restaurantId },
      include: { openingHours: true },
    });
    if (!restaurant) throw new AppException('NOT_FOUND', HttpStatus.NOT_FOUND);
    if (!restaurant.isAcceptingOrders) {
      throw new AppException('RESTAURANT_NOT_ACCEPTING', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    const now = new Date();
    if (!isOpenAt(restaurant.openingHours, restaurant.timezone, now)) {
      throw new AppException('RESTAURANT_CLOSED', HttpStatus.UNPROCESSABLE_ENTITY);
    }

    const [{ distanceM }] = await db.$queryRaw<{ distanceM: number }[]>`
      SELECT round(ST_Distance(location, ST_SetSRID(ST_MakePoint(${dto.location.lng}, ${dto.location.lat}), 4326)::geography))::int AS "distanceM"
      FROM "Restaurant" WHERE id = ${restaurant.id}`;
    if (distanceM > restaurant.deliveryRadiusM) {
      throw new AppException('OUT_OF_DELIVERY_ZONE', HttpStatus.UNPROCESSABLE_ENTITY, {
        distanceM,
        radiusM: restaurant.deliveryRadiusM,
      });
    }

    const lines = priceLines(dto.items, await this.loadMenu(db, restaurant.id, dto.items.map((line) => line.menuItemId)));
    const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
    const fee = deliveryFee(distanceM, restaurant.deliveryBaseFee, restaurant.deliveryPerKmFee);
    const promo = dto.promoCode
      ? await this.checkPromo(db, normalizePromoCode(dto.promoCode), { userId, subtotal, restaurantId: restaurant.id, now })
      : null;
    const discount = promo?.applied ? promo.discount : 0;

    return {
      restaurantId: restaurant.id,
      lines,
      subtotal,
      distanceM,
      deliveryFee: fee,
      discount,
      total: subtotal + fee - discount,
      etaMinutes: restaurant.avgPrepMinutes + travelMinutes(distanceM),
      promo,
    };
  }

  private async loadMenu(db: Db, restaurantId: string, itemIds: string[]): Promise<Map<string, MenuItemForPricing>> {
    const items = await db.menuItem.findMany({
      where: { id: { in: itemIds }, restaurantId },
      include: { optionGroups: { include: { options: true } } },
    });
    return new Map(
      items.map((item) => [
        item.id,
        {
          id: item.id,
          name: item.name,
          price: item.price,
          isAvailable: item.isAvailable,
          optionGroups: item.optionGroups.map((group) => ({
            id: group.id,
            minSelect: group.minSelect,
            maxSelect: group.maxSelect,
            options: group.options.map((option) => ({ id: option.id, name: option.name, priceDelta: option.priceDelta })),
          })),
        },
      ]),
    );
  }

  private async checkPromo(
    db: Db,
    code: string,
    context: { userId: string; subtotal: number; restaurantId: string; now: Date },
  ): Promise<QuotePromo> {
    const promo = await db.promoCode.findUnique({ where: { code } });
    if (!promo) return { code, applied: false, error: 'PROMO_NOT_FOUND' };
    const result = evaluatePromo(promo, context);
    if (!result.ok) return { code, applied: false, error: result.error };
    const used = await db.promoRedemption.findUnique({
      where: { promoCodeId_userId: { promoCodeId: promo.id, userId: context.userId } },
      select: { id: true },
    });
    if (used) return { code, applied: false, error: 'PROMO_ALREADY_USED' };
    return { code, applied: true, discount: result.discount };
  }
}
