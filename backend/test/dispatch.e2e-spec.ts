import { randomUUID } from 'node:crypto';
import type { Job } from 'bullmq';
import request from 'supertest';
import { DispatchProcessor } from '@/api/dispatch/processors/dispatch.processor.js';
import { RedisService } from '@/infra/redis/redis.service.js';
import { seed } from '../prisma/seed.js';
import { tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

const COURIERS = ['maksym', 'ihor', 'andrii', 'oksana'];

describe('dispatch', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  const tokens = new Map<string, string>();
  const userIds = new Map<string, string>();
  const as = (name: string) => ({ Authorization: `Bearer ${tokens.get(name)}` });
  let napoli: { lat: number; lng: number };

  const sweep = () => ctx.app.get(DispatchProcessor).process({ name: 'sweep' } as Job);

  const placeOrder = async () => {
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
    await ctx.prisma.order.update({
      where: { id: res.body.id },
      data: { status: 'PREPARING', dispatchStartedAt: new Date() },
    });
    return res.body.id as string;
  };

  const goOnline = async (name: string, northM: number) => {
    await http().post('/courier/online').set(as(name)).expect(204);
    await http()
      .post('/courier/location')
      .set(as(name))
      .send({ lat: napoli.lat + northM / 111_000, lng: napoli.lng })
      .expect(204);
  };

  const pendingOffers = () =>
    ctx.prisma.deliveryOffer.findMany({ where: { status: 'PENDING' }, select: { orderId: true, courierId: true } });

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
    const redis = ctx.app.get(RedisService).client;
    const keys = await redis.keys('courier*');
    if (keys.length > 0) await redis.del(...keys);
    for (const name of ['olena', ...COURIERS]) {
      const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email: `${name}@quickbite.test` } });
      tokens.set(name, await tokenFor(ctx.app, user));
      userIds.set(name, user.id);
    }
    napoli = await ctx.prisma.restaurant.findUniqueOrThrow({
      where: { slug: 'napoli-pizza' },
      select: { lat: true, lng: true },
    });
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('offers the order to the nearest free online courier', async () => {
    const busyOrder = await placeOrder();
    await ctx.prisma.order.update({ where: { id: busyOrder }, data: { status: 'DELIVERED' } });
    await goOnline('oksana', 100);
    await ctx.prisma.courierProfile.update({
      where: { userId: userIds.get('oksana') },
      data: { activeOrderId: busyOrder },
    });
    await goOnline('andrii', 200);
    await ctx.prisma.courierProfile.update({ where: { userId: userIds.get('andrii') }, data: { isOnline: false } });
    await goOnline('maksym', 500);
    await goOnline('ihor', 1500);
    const orderId = await placeOrder();

    await sweep();

    const offers = await ctx.prisma.deliveryOffer.findMany({ where: { orderId } });
    expect(offers).toHaveLength(1);
    expect(offers[0]).toMatchObject({ courierId: userIds.get('maksym'), status: 'PENDING' });
    expect(offers[0].expiresAt.getTime() - Date.now()).toBeGreaterThan(25_000);
    expect((await ctx.prisma.order.findUniqueOrThrow({ where: { id: orderId } })).courierEarning).toBeGreaterThan(4000);
    await sweep();
    expect(await pendingOffers()).toHaveLength(1);
  });

  it('expires an unanswered offer and moves on to the next courier', async () => {
    await goOnline('maksym', 500);
    await goOnline('ihor', 1500);
    const orderId = await placeOrder();
    await sweep();
    await ctx.prisma.deliveryOffer.updateMany({ where: { orderId }, data: { expiresAt: new Date(Date.now() - 1000) } });

    await sweep();

    const offers = await ctx.prisma.deliveryOffer.findMany({ where: { orderId }, orderBy: { createdAt: 'asc' } });
    expect(offers.map((offer) => [offer.courierId, offer.status])).toEqual([
      [userIds.get('maksym'), 'EXPIRED'],
      [userIds.get('ihor'), 'PENDING'],
    ]);
  });

  it('keeps a silent courier with an active order online', async () => {
    await goOnline('maksym', 500);
    await goOnline('ihor', 800);
    const orderId = await placeOrder();
    await ctx.prisma.order.update({ where: { id: orderId }, data: { courierId: userIds.get('maksym') } });
    await ctx.prisma.courierProfile.update({ where: { userId: userIds.get('maksym') }, data: { activeOrderId: orderId } });
    const redis = ctx.app.get(RedisService).client;
    const longAgo = Date.now() - 120_000;
    await redis.zadd('couriers:last-seen', longAgo, userIds.get('maksym')!, longAgo, userIds.get('ihor')!);

    await sweep();

    const profiles = await ctx.prisma.courierProfile.findMany({
      where: { userId: { in: [userIds.get('maksym')!, userIds.get('ihor')!] } },
      select: { userId: true, isOnline: true },
    });
    expect(Object.fromEntries(profiles.map((profile) => [profile.userId, profile.isOnline]))).toEqual({
      [userIds.get('maksym')!]: true,
      [userIds.get('ihor')!]: false,
    });
  });
});
