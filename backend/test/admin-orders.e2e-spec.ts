import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { seed } from '../prisma/seed.js';
import { createClientTokens, tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';
import { useRealisticHours } from './utils/opening-hours.js';

const KHRESHCHATYK = { lat: 50.4474, lng: 30.5223 };

describe('admin orders', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = (name: string) => ({ Authorization: `Bearer ${tokens.get(name)}` });

  const placeOrder = async (who = 'olena') => {
    const restaurant = await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } });
    const cola = await ctx.prisma.menuItem.findFirstOrThrow({ where: { name: 'Cola 0.5' } });
    const res = await http()
      .post('/orders')
      .set(as(who))
      .set('Idempotency-Key', randomUUID())
      .send({
        restaurantId: restaurant.id,
        location: KHRESHCHATYK,
        addressText: 'Хрещатик, 22',
        items: [{ menuItemId: cola.id, quantity: 2, optionIds: [] }],
      })
      .expect(201);
    return res.body.id as string;
  };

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
    tokens.set('other', (await createClientTokens(ctx.app, ctx.prisma, 1))[0]);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('shows active orders with counts and problem flags to the admin only', async () => {
    const unpaid = await placeOrder();
    const searching = await placeOrder();
    const fresh = await placeOrder();
    const tenMinutesAgo = new Date(Date.now() - 10 * 60_000);
    await ctx.prisma.order.update({
      where: { id: searching },
      data: { status: 'PREPARING', paidAt: new Date(Date.now() - 3 * 3_600_000), dispatchStartedAt: tenMinutesAgo },
    });
    await ctx.prisma.order.update({ where: { id: fresh }, data: { status: 'PAID', paidAt: new Date() } });

    await http().get('/admin/orders/live').set(as('olena')).expect(403);
    const res = await http().get('/admin/orders/live').set(as('admin')).expect(200);

    expect(res.body.counts).toMatchObject({ PAID: 1, PREPARING: 1, READY: 0 });
    expect(res.body.orders.map((row: { id: string }) => row.id)).toEqual([searching, fresh]);
    expect(res.body.orders.map((row: { id: string }) => row.id)).not.toContain(unpaid);
    expect(res.body.orders[0]).toMatchObject({
      status: 'PREPARING',
      restaurant: { name: 'Napoli Pizza' },
      client: { email: 'olena@quickbite.test' },
      courier: null,
      flags: ['NO_COURIER', 'DELAYED'],
    });
    expect(res.body.orders[1].flags).toEqual([]);
  });

  it('finds orders of any client by status, number or email and pages through them', async () => {
    const mine = await placeOrder();
    const theirs = await placeOrder('other');
    const delivered = await placeOrder('other');
    await ctx.prisma.order.update({ where: { id: delivered }, data: { status: 'DELIVERED' } });
    const list = (query: string) => http().get(`/admin/orders${query}`).set(as('admin')).expect(200);

    await http().get('/admin/orders').set(as('olena')).expect(403);
    const all = await list('?limit=2');
    expect(all.body.items.map((row: { id: string }) => row.id)).toEqual([delivered, theirs]);
    const next = await list(`?limit=2&cursor=${all.body.nextCursor}`);
    expect(next.body).toMatchObject({ items: [{ id: mine }], nextCursor: null });

    expect((await list('?status=DELIVERED')).body.items.map((row: { id: string }) => row.id)).toEqual([delivered]);
    expect((await list('?q=OLENA@quickbite')).body.items.map((row: { id: string }) => row.id)).toEqual([mine]);
    const number = (await ctx.prisma.order.findUniqueOrThrow({ where: { id: theirs } })).number;
    expect((await list(`?q=${number}`)).body.items.map((row: { id: string }) => row.id)).toEqual([theirs]);
  });

  it('shows the admin full order details with history, payments and contacts', async () => {
    const orderId = await placeOrder();

    await http().get(`/admin/orders/${orderId}`).set(as('olena')).expect(403);
    const res = await http().get(`/admin/orders/${orderId}`).set(as('admin')).expect(200);

    expect(res.body).toMatchObject({
      id: orderId,
      status: 'CREATED',
      history: [{ from: null, to: 'CREATED', actorRole: 'CLIENT' }],
      payments: [{ type: 'ORDER', status: 'PENDING' }],
      refunds: [],
      contacts: { client: { email: 'olena@quickbite.test' }, courier: null },
    });
  });

  describe('cancel by admin', () => {
    const pickedUpOrder = async () => {
      const orderId = await placeOrder();
      const maksym = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'maksym@quickbite.test' } });
      await ctx.prisma.payment.updateMany({ where: { orderId }, data: { status: 'SUCCEEDED' } });
      await ctx.prisma.order.update({
        where: { id: orderId },
        data: { status: 'PICKED_UP', paidAt: new Date(), courierId: maksym.id },
      });
      await ctx.prisma.courierProfile.update({ where: { userId: maksym.id }, data: { activeOrderId: orderId } });
      return { orderId, courierId: maksym.id };
    };

    it('cancels a picked-up order, frees the courier and refunds in full', async () => {
      const { orderId, courierId } = await pickedUpOrder();
      const cancel = { reason: 'courier_accident', comment: 'Courier fell off the bike' };

      await http().post(`/admin/orders/${orderId}/cancel`).set(as('olena')).send(cancel).expect(403);
      const res = await http().post(`/admin/orders/${orderId}/cancel`).set(as('admin')).send(cancel).expect(200);

      expect(res.body.status).toBe('CANCELLED');
      expect(res.body.refundedTotal).toBe(res.body.total);
      const order = await ctx.prisma.order.findUniqueOrThrow({
        where: { id: orderId },
        include: { history: { orderBy: { id: 'desc' }, take: 1 }, refunds: true },
      });
      expect(order.history[0]).toMatchObject({ from: 'PICKED_UP', to: 'CANCELLED', actorRole: 'ADMIN', ...cancel });
      expect(order.refunds).toHaveLength(1);
      const courier = await ctx.prisma.courierProfile.findUniqueOrThrow({ where: { userId: courierId } });
      expect(courier.activeOrderId).toBeNull();
      expect(await ctx.prisma.adminAction.count({ where: { targetId: orderId, action: 'order.cancel' } })).toBe(1);
    });

    it('refuses to cancel a delivered order', async () => {
      const { orderId } = await pickedUpOrder();
      await ctx.prisma.order.update({ where: { id: orderId }, data: { status: 'DELIVERED' } });

      const res = await http()
        .post(`/admin/orders/${orderId}/cancel`)
        .set(as('admin'))
        .send({ reason: 'late' })
        .expect(409);

      expect(res.body.code).toBe('INVALID_TRANSITION');
    });
  });
});
