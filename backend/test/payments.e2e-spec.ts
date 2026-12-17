import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import request from 'supertest';
import { seed } from '../prisma/seed.js';
import { createClientTokens, tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

const KHRESHCHATYK = { lat: 50.4474, lng: 30.5223 };
const TUESDAY_NOON_KYIV = new Date('2026-12-15T10:00:00Z');

describe('order payments', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  const tokens = new Map<string, string>();
  let order: Record<string, unknown>;
  const as = (name: string) => ({ Authorization: `Bearer ${tokens.get(name)}` });
  const createOrder = (key: string, body: Record<string, unknown> = order) =>
    http().post('/orders').set(as('olena')).set('Idempotency-Key', key).send(body);

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(TUESDAY_NOON_KYIV);
    ctx.stripe.reset();
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
    const olena = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'olena@quickbite.test' } });
    tokens.set('olena', await tokenFor(ctx.app, olena));
    tokens.set('other', (await createClientTokens(ctx.app, ctx.prisma, 1))[0]);
    const restaurant = await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } });
    const cola = await ctx.prisma.menuItem.findFirstOrThrow({ where: { name: 'Cola 0.5' } });
    order = {
      restaurantId: restaurant.id,
      location: KHRESHCHATYK,
      addressText: 'Хрещатик, 22',
      items: [{ menuItemId: cola.id, quantity: 3, optionIds: [] }],
    };
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('creates a stripe payment for the server-computed total and returns its client secret', async () => {
    const res = await createOrder(randomUUID()).expect(201);
    expect(ctx.stripe.paymentIntents.create).toHaveBeenCalledTimes(1);
    const [params, options] = ctx.stripe.paymentIntents.create.mock.calls[0];
    expect(params).toMatchObject({
      amount: res.body.total,
      currency: 'uah',
      automatic_payment_methods: { enabled: true },
      metadata: { orderId: res.body.id, type: 'ORDER' },
    });
    expect(options).toEqual({ idempotencyKey: `order:${res.body.id}:payment` });
    expect(res.body.payment).toEqual({ clientSecret: 'pi_test_1_secret_test' });
    const payment = await ctx.prisma.payment.findFirstOrThrow({ where: { orderId: res.body.id } });
    expect(payment).toMatchObject({ type: 'ORDER', stripePaymentIntentId: 'pi_test_1', amount: res.body.total, status: 'PENDING' });
  });

  it('refuses an amount sent by the client', async () => {
    const res = await createOrder(randomUUID(), { ...order, total: 100, amount: 100 }).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(ctx.stripe.paymentIntents.create).not.toHaveBeenCalled();
  });

  it('returns the same payment when the same checkout attempt is repeated', async () => {
    const key = randomUUID();
    const first = await createOrder(key).expect(201);
    const second = await createOrder(key).expect(200);
    expect(second.body.id).toBe(first.body.id);
    expect(second.body.payment).toEqual(first.body.payment);
    expect(ctx.stripe.paymentIntents.create).toHaveBeenCalledTimes(1);
    expect(await ctx.prisma.payment.count()).toBe(1);
  });

  it('answers 503 when stripe is unreachable and finishes the payment on retry', async () => {
    ctx.stripe.paymentIntents.create.mockRejectedValueOnce(
      new Stripe.errors.StripeConnectionError({ message: 'connection refused', type: 'api_error' }),
    );
    const key = randomUUID();
    const failed = await createOrder(key).expect(503);
    expect(failed.body.code).toBe('PAYMENT_UNAVAILABLE');
    expect(await ctx.prisma.order.count({ where: { status: 'CREATED' } })).toBe(1);
    expect(await ctx.prisma.payment.count()).toBe(0);

    const retried = await createOrder(key).expect(200);
    expect(retried.body.payment).toEqual({ clientSecret: expect.stringMatching(/_secret_/) });
    expect(await ctx.prisma.order.count()).toBe(1);
    expect(await ctx.prisma.payment.count()).toBe(1);
  });

  it('gives the client secret again for an unpaid order, only to its owner', async () => {
    const created = await createOrder(randomUUID()).expect(201);
    const again = await http().get(`/orders/${created.body.id}/payment`).set(as('olena')).expect(200);
    expect(again.body).toEqual(created.body.payment);
    await http().get(`/orders/${created.body.id}/payment`).set(as('other')).expect(404);
  });

  it('refuses to pay an order that is no longer waiting for payment', async () => {
    const created = await createOrder(randomUUID()).expect(201);
    await ctx.prisma.order.update({ where: { id: created.body.id }, data: { status: 'PAID' } });
    const res = await http().get(`/orders/${created.body.id}/payment`).set(as('olena')).expect(409);
    expect(res.body.code).toBe('ORDER_NOT_PAYABLE');
    const repeated = await http().get(`/orders/${created.body.id}`).set(as('olena')).expect(200);
    expect(repeated.body.status).toBe('PAID');
  });
});
