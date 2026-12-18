import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { seed } from '../prisma/seed.js';
import { tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

describe('one courier, two offers', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());

  beforeAll(async () => {
    ctx = await createTestApp();
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('assigns only one order when both offers are accepted at once', async () => {
    const olena = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'olena@quickbite.test' } });
    const maksym = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'maksym@quickbite.test' } });
    const client = { Authorization: `Bearer ${await tokenFor(ctx.app, olena)}` };
    const courier = { Authorization: `Bearer ${await tokenFor(ctx.app, maksym)}` };
    const restaurant = await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } });
    const cola = await ctx.prisma.menuItem.findFirstOrThrow({ where: { name: 'Cola 0.5' } });
    await ctx.prisma.courierProfile.update({ where: { userId: maksym.id }, data: { isOnline: true } });
    const offers: string[] = [];
    for (let i = 0; i < 2; i++) {
      const res = await http()
        .post('/orders')
        .set(client)
        .set('Idempotency-Key', randomUUID())
        .send({
          restaurantId: restaurant.id,
          location: { lat: 50.4474, lng: 30.5223 },
          addressText: 'Хрещатик, 22',
          items: [{ menuItemId: cola.id, quantity: 6, optionIds: [] }],
        })
        .expect(201);
      await ctx.prisma.order.update({ where: { id: res.body.id }, data: { status: 'READY' } });
      const offer = await ctx.prisma.deliveryOffer.create({
        data: { orderId: res.body.id, courierId: maksym.id, expiresAt: new Date(Date.now() + 30_000) },
      });
      offers.push(offer.id);
    }

    const results = await Promise.all(
      offers.map((id) => http().post(`/courier/offers/${id}/accept`).set(courier)),
    );

    expect(results.map((res) => res.status).sort((a, b) => a - b)).toEqual([200, 409]);
    const loser = results.find((res) => res.status === 409)!;
    expect(loser.body.code).toBe('COURIER_BUSY');
    const winner = results.find((res) => res.status === 200)!;
    const profile = await ctx.prisma.courierProfile.findUniqueOrThrow({ where: { userId: maksym.id } });
    expect(profile.activeOrderId).toBe(winner.body.id);
    expect(await ctx.prisma.order.count({ where: { courierId: maksym.id } })).toBe(1);
  });
});
