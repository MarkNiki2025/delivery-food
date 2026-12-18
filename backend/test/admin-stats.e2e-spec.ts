import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { seed } from '../prisma/seed.js';
import { tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { useRealisticHours } from './utils/opening-hours.js';
import { resetDb } from './utils/reset-db.js';

const KHRESHCHATYK = { lat: 50.4474, lng: 30.5223 };
const DAY_MS = 86_400_000;

describe('admin stats', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = (name: string) => ({ Authorization: `Bearer ${tokens.get(name)}` });

  const paidOrder = async (paidAt: Date, status: 'DELIVERED' | 'CANCELLED', refundedTotal = 0) => {
    const restaurant = await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } });
    const cola = await ctx.prisma.menuItem.findFirstOrThrow({ where: { name: 'Cola 0.5' } });
    const res = await http()
      .post('/orders')
      .set(as('olena'))
      .set('Idempotency-Key', randomUUID())
      .send({
        restaurantId: restaurant.id,
        location: KHRESHCHATYK,
        addressText: 'Хрещатик, 22',
        items: [{ menuItemId: cola.id, quantity: 2, optionIds: [] }],
      })
      .expect(201);
    await ctx.prisma.order.update({ where: { id: res.body.id }, data: { status, paidAt, refundedTotal } });
    return res.body.total as number;
  };

  const kyivDate = (at: Date) => at.toLocaleDateString('sv-SE', { timeZone: 'Europe/Kyiv' });

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
    await useRealisticHours(ctx.prisma);
    for (const name of ['olena', 'admin']) {
      const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email: `${name}@quickbite.test` } });
      tokens.set(name, await tokenFor(ctx.app, user));
    }
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('sums revenue per day without cancelled orders and with refunds taken off', async () => {
    const now = new Date();
    const yesterday = new Date(now.getTime() - DAY_MS);
    const today = await paidOrder(now, 'DELIVERED', 500);
    const before = await paidOrder(yesterday, 'DELIVERED');
    const cancelled = await paidOrder(now, 'CANCELLED', 0);

    await http().get('/admin/stats?days=7').set(as('olena')).expect(403);
    const res = await http().get('/admin/stats?days=7').set(as('admin')).expect(200);

    const revenue = today - 500 + before;
    expect(res.body.totals).toEqual({
      revenue,
      orders: 2,
      avgCheck: Math.round(revenue / 2),
      refunded: 500,
      cancelRate: 1 / 3,
    });
    expect(cancelled).toBeGreaterThan(0);
    expect(res.body.daily).toHaveLength(7);
    const byDate = Object.fromEntries(
      res.body.daily.map((day: { date: string; revenue: number; orders: number }) => [day.date, day]),
    );
    expect(byDate[kyivDate(now)]).toEqual({ date: kyivDate(now), revenue: today - 500, orders: 1 });
    expect(byDate[kyivDate(yesterday)]).toEqual({ date: kyivDate(yesterday), revenue: before, orders: 1 });
    expect(res.body.byRestaurant).toEqual([expect.objectContaining({ name: 'Napoli Pizza', revenue, orders: 2 })]);
    expect(res.body.byHour).toHaveLength(24);
  });
});
