import { evaluatePromo, normalizePromoCode, type PromoRule } from './promo-rules.js';

const NAPOLI = 'napoli-id';
const NOW = new Date('2026-12-16T12:00:00Z');

const percent10: PromoRule = {
  type: 'PERCENT',
  value: 10,
  minOrderAmount: 20000,
  validFrom: new Date('2026-01-01T00:00:00Z'),
  validTo: new Date('2027-01-01T00:00:00Z'),
  usageLimit: 100,
  usedCount: 0,
  restaurantId: NAPOLI,
};

const fixed50: PromoRule = { ...percent10, type: 'FIXED', value: 5000, minOrderAmount: 0, restaurantId: null };

const context = (subtotal: number, restaurantId = NAPOLI, now = NOW) => ({ subtotal, restaurantId, now });

describe('evaluatePromo', () => {
  it('takes a percent of the subtotal', () => {
    expect(evaluatePromo(percent10, context(42000))).toEqual({ ok: true, discount: 4200 });
  });

  it('rounds a percent discount down to the kopeck', () => {
    expect(evaluatePromo(percent10, context(20950))).toEqual({ ok: true, discount: 2095 });
    expect(evaluatePromo({ ...percent10, value: 15 }, context(20001))).toEqual({ ok: true, discount: 3000 });
  });

  it('never gives a fixed discount above the subtotal', () => {
    expect(evaluatePromo(fixed50, context(3000))).toEqual({ ok: true, discount: 3000 });
    expect(evaluatePromo(fixed50, context(42000))).toEqual({ ok: true, discount: 5000 });
  });

  it('applies a code without restaurant to any restaurant', () => {
    expect(evaluatePromo(fixed50, context(42000, 'sakura-id'))).toEqual({ ok: true, discount: 5000 });
  });

  it('requires the minimum order amount', () => {
    expect(evaluatePromo(percent10, context(19999))).toEqual({ ok: false, error: 'PROMO_MIN_ORDER' });
    expect(evaluatePromo(percent10, context(20000)).ok).toBe(true);
  });

  it('is active from validFrom inclusive to validTo exclusive', () => {
    expect(evaluatePromo(percent10, context(42000, NAPOLI, percent10.validFrom)).ok).toBe(true);
    expect(evaluatePromo(percent10, context(42000, NAPOLI, percent10.validTo))).toEqual({
      ok: false,
      error: 'PROMO_NOT_ACTIVE',
    });
    expect(evaluatePromo(percent10, context(42000, NAPOLI, new Date('2025-12-31T23:59:59Z')))).toEqual({
      ok: false,
      error: 'PROMO_NOT_ACTIVE',
    });
  });

  it('rejects a code bound to another restaurant', () => {
    expect(evaluatePromo(percent10, context(42000, 'sakura-id'))).toEqual({
      ok: false,
      error: 'PROMO_WRONG_RESTAURANT',
    });
  });

  it('rejects an exhausted code', () => {
    expect(evaluatePromo({ ...percent10, usedCount: 100 }, context(42000))).toEqual({
      ok: false,
      error: 'PROMO_LIMIT_REACHED',
    });
  });
});

describe('normalizePromoCode', () => {
  it('trims and uppercases', () => {
    expect(normalizePromoCode(' pizza10 ')).toBe('PIZZA10');
  });
});
