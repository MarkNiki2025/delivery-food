import { transition } from '@/api/orders/order-state-machine.js';
import { seed } from '../prisma/seed.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

describe('order transitions', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  async function createdOrder(): Promise<string> {
    const client = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'olena@quickbite.test' } });
    const restaurant = await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } });
    const order = await ctx.prisma.order.create({
      data: {
        clientId: client.id,
        restaurantId: restaurant.id,
        idempotencyKey: crypto.randomUUID(),
        addressText: 'вулиця Хрещатик, 22',
        lat: 50.4474,
        lng: 30.5223,
        distanceM: 310,
        subtotal: 20000,
        deliveryFee: 2900,
        discount: 0,
        total: 22900,
        history: { create: { from: null, to: 'CREATED' } },
      },
    });
    return order.id;
  }

  it('moves the status and writes history in one transaction', async () => {
    const orderId = await createdOrder();
    const row = await ctx.prisma.$transaction((tx) =>
      transition(tx, { orderId, from: 'CREATED', to: 'PAID', actor: 'SYSTEM', reason: 'payment_intent.succeeded' }),
    );
    const order = await ctx.prisma.order.findUniqueOrThrow({ where: { id: orderId }, include: { history: { orderBy: { id: 'asc' } } } });
    expect(order.status).toBe('PAID');
    expect(order.history.map((entry) => [entry.from, entry.to])).toEqual([
      [null, 'CREATED'],
      ['CREATED', 'PAID'],
    ]);
    expect(row).toMatchObject({ from: 'CREATED', to: 'PAID', actorRole: null, reason: 'payment_intent.succeeded' });
  });

  it('lets only one of two parallel transitions win', async () => {
    const orderId = await createdOrder();
    const results = await Promise.allSettled([
      ctx.prisma.$transaction((tx) => transition(tx, { orderId, from: 'CREATED', to: 'PAID', actor: 'SYSTEM' })),
      ctx.prisma.$transaction((tx) => transition(tx, { orderId, from: 'CREATED', to: 'PAID', actor: 'SYSTEM' })),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const failure = results.find((result) => result.status === 'rejected');
    expect(failure?.reason).toMatchObject({ code: 'INVALID_TRANSITION' });
    expect(await ctx.prisma.orderStatusHistory.count({ where: { orderId, to: 'PAID' } })).toBe(1);
  });

  it('refuses a transition from a status the order no longer has', async () => {
    const orderId = await createdOrder();
    const attempt = ctx.prisma.$transaction((tx) =>
      transition(tx, { orderId, from: 'PAID', to: 'ACCEPTED', actor: 'RESTAURANT' }),
    );
    await expect(attempt).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
    expect((await ctx.prisma.order.findUniqueOrThrow({ where: { id: orderId } })).status).toBe('CREATED');
  });

  it('refuses a transition the actor may not make, without touching the order', async () => {
    const orderId = await createdOrder();
    const attempt = ctx.prisma.$transaction((tx) => transition(tx, { orderId, from: 'CREATED', to: 'PAID', actor: 'CLIENT' }));
    await expect(attempt).rejects.toMatchObject({ code: 'INVALID_TRANSITION' });
    expect(await ctx.prisma.orderStatusHistory.count({ where: { orderId } })).toBe(1);
  });
});
