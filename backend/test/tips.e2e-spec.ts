import { randomUUID } from 'node:crypto';
import type { Job } from 'bullmq';
import Stripe from 'stripe';
import request from 'supertest';
import { PaymentsProcessor } from '@/api/payments/processors/payments.processor.js';
import { seed } from '../prisma/seed.js';
import { createClientTokens, tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

const KHRESHCHATYK = { lat: 50.4474, lng: 30.5223 };
const TUESDAY_NOON_KYIV = new Date('2026-12-15T10:00:00Z');

describe('courier tips', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = (name: string) => ({ Authorization: `Bearer ${tokens.get(name)}` });
  let order: { id: string; total: number };

  const tip = (amount: unknown, who = 'olena') => http().post(`/orders/${order.id}/tip`).set(as(who)).send({ amount });

  const succeed = (intentId: string, amount: number) => {
    const { payload, signature } = ctx.stripe.signed({
      id: `evt_${randomUUID()}`,
      object: 'event',
      type: 'payment_intent.succeeded',
      data: { object: { id: intentId, object: 'payment_intent', amount, currency: 'uah' } },
    });
    return http()
      .post('/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', signature)
      .send(payload)
      .expect(200);
  };

  const tipPayment = () => ctx.prisma.payment.findUniqueOrThrow({ where: { orderId_type: { orderId: order.id, type: 'TIP' } } });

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
    order = res.body;
    await succeed('pi_test_1', order.total);
    await ctx.prisma.order.update({ where: { id: order.id }, data: { status: 'DELIVERED' } });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('creates a separate stripe payment for the tip', async () => {
    const res = await tip(5000).expect(201);
    expect(res.body).toEqual({ clientSecret: 'pi_test_2_secret_test' });
    expect(ctx.stripe.paymentIntents.create).toHaveBeenLastCalledWith(
      {
        amount: 5000,
        currency: 'uah',
        automatic_payment_methods: { enabled: true },
        metadata: { orderId: order.id, type: 'TIP' },
      },
      { idempotencyKey: `order:${order.id}:tip:5000` },
    );
    expect(await tipPayment()).toMatchObject({ amount: 5000, status: 'PENDING', stripePaymentIntentId: 'pi_test_2' });
  });

  it('marks the tip paid without touching the order', async () => {
    await tip(2000).expect(201);
    await succeed('pi_test_2', 2000);
    const state = await ctx.prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(state.status).toBe('DELIVERED');
    expect(state.total).toBe(order.total);
    expect((await tipPayment()).status).toBe('SUCCEEDED');
  });

  it('returns the same payment when the client asks again', async () => {
    const first = await tip(2000).expect(201);
    const second = await tip(2000).expect(201);
    expect(second.body).toEqual(first.body);
    expect(ctx.stripe.paymentIntents.create).toHaveBeenCalledTimes(2);
  });

  it('changes the amount while the tip is not paid yet', async () => {
    await tip(2000).expect(201);
    const res = await tip(5000).expect(201);
    expect(res.body).toEqual({ clientSecret: 'pi_test_2_secret_test' });
    expect(ctx.stripe.paymentIntents.update).toHaveBeenCalledWith('pi_test_2', { amount: 5000 });
    expect((await tipPayment()).amount).toBe(5000);
    await succeed('pi_test_2', 5000);
    expect((await tipPayment()).status).toBe('SUCCEEDED');
  });

  it('creates the tip with another amount after stripe refused the first one', async () => {
    ctx.stripe.paymentIntents.create.mockRejectedValueOnce(
      new Stripe.errors.StripeInvalidRequestError({
        message: 'Amount must convert to at least 200 grosz.',
        type: 'invalid_request_error',
        code: 'amount_too_small',
      }),
    );
    const refused = await tip(2000).expect(422);
    expect(refused.body.code).toBe('AMOUNT_TOO_SMALL');
    await tip(5000).expect(201);
    expect(ctx.stripe.paymentIntents.create).toHaveBeenLastCalledWith(expect.anything(), {
      idempotencyKey: `order:${order.id}:tip:5000`,
    });
  });

  it('refuses a second tip once one is paid', async () => {
    await tip(2000).expect(201);
    await succeed('pi_test_2', 2000);
    const res = await tip(5000).expect(409);
    expect(res.body.code).toBe('TIP_ALREADY_PAID');
  });

  it('accepts tips only after delivery', async () => {
    await ctx.prisma.order.update({ where: { id: order.id }, data: { status: 'PICKED_UP' } });
    const res = await tip(2000).expect(409);
    expect(res.body.code).toBe('ORDER_NOT_DELIVERED');
    expect(ctx.stripe.paymentIntents.create).toHaveBeenCalledTimes(1);
  });

  it('hides other clients orders', async () => {
    await tip(2000, 'other').expect(404);
  });

  it('validates the amount', async () => {
    await tip(0).expect(400);
    await tip(50).expect(400);
    await tip(20.5).expect(400);
    await tip(500_001).expect(400);
    await tip('2000').expect(400);
  });

  it('finds a paid tip whose webhook was lost', async () => {
    await tip(2000).expect(201);
    ctx.stripe.intents.get('pi_test_2')!.status = 'succeeded';
    await ctx.prisma.payment.update({
      where: { stripePaymentIntentId: 'pi_test_2' },
      data: { createdAt: new Date(TUESDAY_NOON_KYIV.getTime() - 3 * 60_000) },
    });
    await ctx.app.get(PaymentsProcessor).process({ name: 'reconcile' } as Job);
    expect((await tipPayment()).status).toBe('SUCCEEDED');
  });
});
