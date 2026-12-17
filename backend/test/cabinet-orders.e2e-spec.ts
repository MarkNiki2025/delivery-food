import { randomUUID } from 'node:crypto';
import type { Job } from 'bullmq';
import request from 'supertest';
import { PaymentsProcessor } from '@/api/payments/processors/payments.processor.js';
import { seed } from '../prisma/seed.js';
import { tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

const KHRESHCHATYK = { lat: 50.4474, lng: 30.5223 };
const TUESDAY_NOON_KYIV = new Date('2026-12-15T10:00:00Z');
const MINUTE_MS = 60_000;

describe('restaurant cabinet orders', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = (name: string) => ({ Authorization: `Bearer ${tokens.get(name)}` });
  let order: { id: string; total: number };

  const act = (action: string, body: Record<string, unknown> = {}, who = 'napoli') =>
    http().post(`/cabinet/orders/${order.id}/${action}`).set(as(who)).send(body);

  const orderState = () =>
    ctx.prisma.order.findUniqueOrThrow({
      where: { id: order.id },
      include: { refunds: true, history: { orderBy: { createdAt: 'asc' } } },
    });

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(TUESDAY_NOON_KYIV);
    ctx.stripe.reset();
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
    for (const name of ['olena', 'napoli', 'sakura']) {
      const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email: `${name}@quickbite.test` } });
      tokens.set(name, await tokenFor(ctx.app, user));
    }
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
        items: [{ menuItemId: cola.id, quantity: 6, optionIds: [] }],
        promoCode: 'PIZZA10',
      })
      .expect(201);
    order = res.body;
    const { payload, signature } = ctx.stripe.signed({
      id: `evt_${randomUUID()}`,
      object: 'event',
      type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_test_1', object: 'payment_intent', amount: order.total, currency: 'uah' } },
    });
    await http()
      .post('/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', signature)
      .send(payload)
      .expect(200);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('shows a paid order to its restaurant with a three minute deadline', async () => {
    const res = await http().get('/cabinet/orders').query({ status: 'PAID' }).set(as('napoli')).expect(200);
    expect(res.body.items.map((item: { id: string }) => item.id)).toEqual([order.id]);
    expect(new Date(res.body.items[0].acceptDeadline)).toEqual(new Date(TUESDAY_NOON_KYIV.getTime() + 3 * MINUTE_MS));
    const other = await http().get('/cabinet/orders').set(as('sakura')).expect(200);
    expect(other.body.items).toEqual([]);
  });

  it('accepts an order straight into preparing and then marks it ready', async () => {
    const accepted = await act('accept').expect(200);
    expect(accepted.body.status).toBe('PREPARING');
    await act('ready').expect(200);
    const state = await orderState();
    expect(state.status).toBe('READY');
    expect(state.history.map((row) => row.to)).toEqual(['CREATED', 'PAID', 'ACCEPTED', 'PREPARING', 'READY']);
  });

  it('rejects with a reason code, refunds in full and frees the promo code', async () => {
    await act('reject', { reason: 'OUT_OF_STOCK', comment: 'Немає моцарели' }).expect(200);
    const state = await orderState();
    expect(state.status).toBe('REJECTED');
    expect(state.history.at(-1)).toMatchObject({ reason: 'OUT_OF_STOCK', comment: 'Немає моцарели' });
    expect(state.refundedTotal).toBe(order.total);
    expect((await ctx.prisma.promoCode.findUniqueOrThrow({ where: { code: 'PIZZA10' } })).usedCount).toBe(0);
    await act('reject', { reason: 'BECAUSE' }).expect(400);
  });

  it('refuses steps out of order, foreign restaurants and clients', async () => {
    expect((await act('ready').expect(409)).body.code).toBe('INVALID_TRANSITION');
    await act('accept', {}, 'sakura').expect(404);
    await act('accept', {}, 'olena').expect(403);
  });

  it('cancels and refunds an order the restaurant did not accept in time', async () => {
    vi.setSystemTime(new Date(TUESDAY_NOON_KYIV.getTime() + 3 * MINUTE_MS + 1000));
    await ctx.app.get(PaymentsProcessor).process({ name: 'accept-timeout' } as Job);
    const state = await orderState();
    expect(state.status).toBe('CANCELLED');
    expect(state.history.at(-1)).toMatchObject({ to: 'CANCELLED', reason: 'accept_timeout', actorRole: null });
    expect(state.refundedTotal).toBe(order.total);
  });

  it('leaves an accepted order alone when its deadline passes', async () => {
    await act('accept').expect(200);
    vi.setSystemTime(new Date(TUESDAY_NOON_KYIV.getTime() + 5 * MINUTE_MS));
    await ctx.app.get(PaymentsProcessor).process({ name: 'accept-timeout' } as Job);
    expect((await orderState()).status).toBe('PREPARING');
    expect(ctx.stripe.refunds.create).not.toHaveBeenCalled();
  });
});
