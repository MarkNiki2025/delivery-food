import type { PromoCode } from '@/generated/prisma/client.js';

export type PromoRule = Pick<
  PromoCode,
  'type' | 'value' | 'minOrderAmount' | 'validFrom' | 'validTo' | 'usageLimit' | 'usedCount' | 'restaurantId'
>;

export type PromoError =
  | 'PROMO_NOT_FOUND'
  | 'PROMO_NOT_ACTIVE'
  | 'PROMO_MIN_ORDER'
  | 'PROMO_WRONG_RESTAURANT'
  | 'PROMO_ALREADY_USED'
  | 'PROMO_LIMIT_REACHED';

export type PromoContext = { subtotal: number; restaurantId: string; now: Date };

export type PromoResult = { ok: true; discount: number } | { ok: false; error: PromoError };

export function normalizePromoCode(input: string): string {
  return input.trim().toUpperCase();
}

export function evaluatePromo(promo: PromoRule, context: PromoContext): PromoResult {
  const now = context.now.getTime();
  if (now < promo.validFrom.getTime() || now >= promo.validTo.getTime()) {
    return { ok: false, error: 'PROMO_NOT_ACTIVE' };
  }
  if (promo.restaurantId !== null && promo.restaurantId !== context.restaurantId) {
    return { ok: false, error: 'PROMO_WRONG_RESTAURANT' };
  }
  if (context.subtotal < promo.minOrderAmount) {
    return { ok: false, error: 'PROMO_MIN_ORDER' };
  }
  if (promo.usedCount >= promo.usageLimit) {
    return { ok: false, error: 'PROMO_LIMIT_REACHED' };
  }
  const raw = promo.type === 'PERCENT' ? Math.floor((context.subtotal * promo.value) / 100) : promo.value;
  return { ok: true, discount: Math.min(raw, context.subtotal) };
}
