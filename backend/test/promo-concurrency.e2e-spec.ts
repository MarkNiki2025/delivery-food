import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { seed } from '../prisma/seed.js';
import { createClientTokens } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

const KHRESHCHATYK = { lat: 50.4474, lng: 30.5223 };
const TUESDAY_NOON_KYIV = new Date('2026-12-15T10:00:00Z');
const DAY_MS = 24 * 60 * 60 * 1000;

describe('promo code under concurrent orders', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let colaOrder: Record<string, unknown>;
  const http = () => request(ctx.app.getHttpServer());

  const placeOrder = (token: string, promoCode: string) =>
    http()
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ ...colaOrder, promoCode });

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(TUESDAY_NOON_KYIV);
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
    const napoli = await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } });
    const cola = await ctx.prisma.menuItem.findFirstOrThrow({ where: { name: 'Cola 0.5' } });
    colaOrder = {
      restaurantId: napoli.id,
      location: KHRESHCHATYK,
      addressText: 'Хрещатик, 22',
      items: [{ menuItemId: cola.id, quantity: 1, optionIds: [] }],
    };
    await ctx.prisma.promoCode.create({
      data: {
        code: 'RACE3',
        type: 'FIXED',
        value: 1000,
        usageLimit: 3,
        validFrom: new Date(TUESDAY_NOON_KYIV.getTime() - DAY_MS),
        validTo: new Date(TUESDAY_NOON_KYIV.getTime() + DAY_MS),
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('never exceeds the usage limit when ten clients order at once', async () => {
    const tokens = await createClientTokens(ctx.app, ctx.prisma, 10);
    const results = await Promise.all(tokens.map((token) => placeOrder(token, 'race3')));

    const created = results.filter((res) => res.status === 201);
    const rejected = results.filter((res) => res.status !== 201);
    expect(created).toHaveLength(3);
    expect(rejected.map((res) => [res.status, res.body.code])).toEqual(
      Array.from({ length: 7 }, () => [409, 'PROMO_LIMIT_REACHED']),
    );
    expect(created.every((res) => res.body.discount === 1000)).toBe(true);

    const promo = await ctx.prisma.promoCode.findUniqueOrThrow({ where: { code: 'RACE3' } });
    expect(promo.usedCount).toBe(3);
    expect(await ctx.prisma.promoRedemption.count({ where: { promoCodeId: promo.id } })).toBe(3);
    expect(await ctx.prisma.order.count({ where: { promoCodeId: promo.id } })).toBe(3);
    expect(await ctx.prisma.order.count()).toBe(3);
  });

  it('lets one client redeem a code once even from parallel checkouts', async () => {
    const [token] = await createClientTokens(ctx.app, ctx.prisma, 1);
    const results = await Promise.all(Array.from({ length: 5 }, () => placeOrder(token, 'RACE3')));

    expect(results.filter((res) => res.status === 201)).toHaveLength(1);
    expect(results.filter((res) => res.status !== 201).map((res) => [res.status, res.body.code])).toEqual(
      Array.from({ length: 4 }, () => [409, 'PROMO_ALREADY_USED']),
    );
    const promo = await ctx.prisma.promoCode.findUniqueOrThrow({ where: { code: 'RACE3' } });
    expect(promo.usedCount).toBe(1);
    expect(await ctx.prisma.order.count()).toBe(1);
  });
});
