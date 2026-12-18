import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { seed } from '../prisma/seed.js';
import { createClientTokens, tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { useRealisticHours } from './utils/opening-hours.js';
import { resetDb } from './utils/reset-db.js';

const KHRESHCHATYK = { lat: 50.4474, lng: 30.5223 };
const complaint = { reason: 'COLD_FOOD', text: 'Pizza arrived cold' };

describe('complaints', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = (name: string) => ({ Authorization: `Bearer ${tokens.get(name)}` });

  const paidOrder = async (status: 'DELIVERED' | 'PREPARING') => {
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
    await ctx.prisma.payment.updateMany({ where: { orderId: res.body.id }, data: { status: 'SUCCEEDED' } });
    await ctx.prisma.order.update({
      where: { id: res.body.id },
      data: { status, paidAt: new Date(), deliveredAt: status === 'DELIVERED' ? new Date() : null },
    });
    return res.body as { id: string; total: number };
  };

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    ctx.stripe.reset();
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

  it('accepts one complaint on a delivered order from its owner only', async () => {
    const delivered = await paidOrder('DELIVERED');
    const preparing = await paidOrder('PREPARING');

    await http().post(`/orders/${delivered.id}/complaint`).set(as('other')).send(complaint).expect(404);
    const res = await http().post(`/orders/${delivered.id}/complaint`).set(as('olena')).send(complaint).expect(201);
    expect(res.body).toMatchObject({ orderId: delivered.id, ...complaint, status: 'OPEN' });

    const again = await http().post(`/orders/${delivered.id}/complaint`).set(as('olena')).send(complaint).expect(409);
    expect(again.body.code).toBe('COMPLAINT_EXISTS');
    const early = await http().post(`/orders/${preparing.id}/complaint`).set(as('olena')).send(complaint).expect(409);
    expect(early.body.code).toBe('COMPLAINT_NOT_ALLOWED');
  });

  it('lets the admin resolve a complaint with a partial refund', async () => {
    const order = await paidOrder('DELIVERED');
    const created = await http().post(`/orders/${order.id}/complaint`).set(as('olena')).send(complaint).expect(201);

    await http().get('/admin/complaints').set(as('olena')).expect(403);
    const open = await http().get('/admin/complaints?status=OPEN').set(as('admin')).expect(200);
    expect(open.body.items).toEqual([
      expect.objectContaining({
        id: created.body.id,
        order: expect.objectContaining({ id: order.id }),
        client: expect.objectContaining({ email: 'olena@quickbite.test' }),
      }),
    ]);

    const resolved = await http()
      .post(`/admin/complaints/${created.body.id}/resolve`)
      .set(as('admin'))
      .send({ status: 'RESOLVED', resolution: 'Sorry, refunding the drinks', refundAmount: 1000 })
      .expect(200);

    expect(resolved.body).toMatchObject({ status: 'RESOLVED', resolution: 'Sorry, refunding the drinks' });
    const state = await ctx.prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(state.refundedTotal).toBe(1000);
    expect(await ctx.prisma.adminAction.count({ where: { action: 'complaint.resolve' } })).toBe(1);
    await http()
      .post(`/admin/complaints/${created.body.id}/resolve`)
      .set(as('admin'))
      .send({ status: 'REJECTED', resolution: 'again' })
      .expect(409);
  });
});
