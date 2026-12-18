import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { RedisService } from '@/infra/redis/redis.service.js';
import { seed } from '../prisma/seed.js';
import { tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

describe('courier orders', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  const tokens = new Map<string, string>();
  const userIds = new Map<string, string>();
  const as = (name: string) => ({ Authorization: `Bearer ${tokens.get(name)}` });
  let orderId: string;

  const offerTo = (courier: string, expiresInMs = 30_000) =>
    ctx.prisma.deliveryOffer.create({
      data: { orderId, courierId: userIds.get(courier)!, expiresAt: new Date(Date.now() + expiresInMs) },
    });

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
    const redis = ctx.app.get(RedisService).client;
    const keys = await redis.keys('courier*');
    if (keys.length > 0) await redis.del(...keys);
    for (const name of ['olena', 'napoli', 'maksym', 'ihor']) {
      const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email: `${name}@quickbite.test` } });
      tokens.set(name, await tokenFor(ctx.app, user));
      userIds.set(name, user.id);
    }
    const restaurant = await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } });
    const cola = await ctx.prisma.menuItem.findFirstOrThrow({ where: { name: 'Cola 0.5' } });
    const res = await http()
      .post('/orders')
      .set(as('olena'))
      .set('Idempotency-Key', randomUUID())
      .send({
        restaurantId: restaurant.id,
        location: { lat: 50.4474, lng: 30.5223 },
        addressText: 'Хрещатик, 22',
        items: [{ menuItemId: cola.id, quantity: 6, optionIds: [] }],
      })
      .expect(201);
    orderId = res.body.id;
    await ctx.prisma.order.update({ where: { id: orderId }, data: { status: 'PREPARING', courierEarning: 4200 } });
    await ctx.prisma.courierProfile.updateMany({ data: { isOnline: true } });
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('accepts, waits for ready, picks up and delivers, then is free again', async () => {
    const offer = await offerTo('maksym');
    const offered = await http().get('/courier/me').set(as('maksym')).expect(200);
    expect(offered.body).toMatchObject({
      offer: {
        id: offer.id,
        order: { id: orderId, restaurant: { name: 'Napoli Pizza' }, addressText: 'Хрещатик, 22', courierEarning: 4200 },
      },
      activeOrder: null,
    });
    const accepted = await http().post(`/courier/offers/${offer.id}/accept`).set(as('maksym')).expect(200);
    const busy = await http().get('/courier/me').set(as('maksym')).expect(200);
    expect(busy.body).toMatchObject({ offer: null, activeOrder: { id: orderId, status: 'PREPARING' } });
    expect(accepted.body).toMatchObject({ id: orderId, courierEarning: 4200, courier: { name: 'Максим' } });

    expect((await http().post(`/courier/orders/${orderId}/pick-up`).set(as('maksym')).expect(409)).body.code).toBe(
      'INVALID_TRANSITION',
    );
    await http().post(`/cabinet/orders/${orderId}/ready`).set(as('napoli')).expect(200);
    await http().post(`/courier/orders/${orderId}/pick-up`).set(as('ihor')).expect(404);
    await http().post(`/courier/orders/${orderId}/pick-up`).set(as('maksym')).expect(200);
    await http().post(`/courier/orders/${orderId}/deliver`).set(as('maksym')).expect(200);

    const seen = await http().get(`/orders/${orderId}`).set(as('olena')).expect(200);
    expect(seen.body).toMatchObject({ status: 'DELIVERED', courier: { name: 'Максим' }, courierEarning: null });
    const profile = await ctx.prisma.courierProfile.findUniqueOrThrow({ where: { userId: userIds.get('maksym') } });
    expect(profile.activeOrderId).toBeNull();
  });

  it('refuses an expired offer', async () => {
    const offer = await offerTo('maksym', -1000);
    const res = await http().post(`/courier/offers/${offer.id}/accept`).set(as('maksym')).expect(409);
    expect(res.body.code).toBe('OFFER_NOT_AVAILABLE');
  });

  it('declines an offer', async () => {
    const offer = await offerTo('maksym');
    await http().post(`/courier/offers/${offer.id}/decline`).set(as('maksym')).expect(204);
    expect((await ctx.prisma.deliveryOffer.findUniqueOrThrow({ where: { id: offer.id } })).status).toBe('DECLINED');
  });
});
