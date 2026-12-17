import { randomUUID } from 'node:crypto';
import { getQueueToken } from '@nestjs/bullmq';
import type { Job, Queue } from 'bullmq';
import request from 'supertest';
import { PaymentsProcessor } from '@/api/payments/processors/payments.processor.js';
import { seed } from '../prisma/seed.js';
import { tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

const KHRESHCHATYK = { lat: 50.4474, lng: 30.5223 };
const TUESDAY_NOON_KYIV = new Date('2026-12-15T10:00:00Z');
const MINUTE_MS = 60_000;

describe('payment reconciliation', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  let token: string;
  let restaurantId: string;
  let colaId: string;

  const run = (name: string) => ctx.app.get(PaymentsProcessor).process({ name } as Job);
  const queue = () => ctx.app.get<Queue>(getQueueToken('payments'));

  const placeOrder = async (promoCode?: string) => {
    const res = await http()
      .post('/orders')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        restaurantId,
        location: KHRESHCHATYK,
        addressText: 'Хрещатик, 22',
        items: [{ menuItemId: colaId, quantity: 6, optionIds: [] }],
        promoCode,
      });
    return res;
  };

  const age = async (orderId: string, minutes: number) => {
    const createdAt = new Date(TUESDAY_NOON_KYIV.getTime() - minutes * MINUTE_MS);
    await ctx.prisma.order.update({ where: { id: orderId }, data: { createdAt } });
    await ctx.prisma.payment.updateMany({ where: { orderId }, data: { createdAt } });
  };

  const paidInStripe = (intentId = 'pi_test_1') => {
    ctx.stripe.intents.get(intentId)!.status = 'succeeded';
  };

  const orderState = (orderId: string) =>
    ctx.prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { payments: true, history: { orderBy: { createdAt: 'asc' } } },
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
    const olena = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'olena@quickbite.test' } });
    token = await tokenFor(ctx.app, olena);
    restaurantId = (await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } })).id;
    colaId = (await ctx.prisma.menuItem.findFirstOrThrow({ where: { name: 'Cola 0.5' } })).id;
  });

  afterEach(async () => {
    vi.useRealTimers();
    for (const scheduler of await queue().getJobSchedulers()) await queue().removeJobScheduler(scheduler.key);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('marks the order paid when stripe has the money but the webhook never came', async () => {
    const { body } = await placeOrder();
    await age(body.id, 3);
    paidInStripe();
    await run('reconcile');
    const order = await orderState(body.id);
    expect(order.status).toBe('PAID');
    expect(order.payments[0].status).toBe('SUCCEEDED');
  });

  it('does not ask stripe about a payment younger than two minutes', async () => {
    const { body } = await placeOrder();
    await age(body.id, 1);
    paidInStripe();
    await run('reconcile');
    expect(ctx.stripe.paymentIntents.retrieve).not.toHaveBeenCalled();
    expect((await orderState(body.id)).status).toBe('CREATED');
  });

  it('makes one transition when the webhook and reconciliation arrive together', async () => {
    const { body } = await placeOrder();
    await age(body.id, 3);
    paidInStripe();
    const event = {
      id: 'evt_race',
      object: 'event',
      type: 'payment_intent.succeeded',
      data: { object: { id: 'pi_test_1', object: 'payment_intent', amount: body.total, currency: 'uah' } },
    };
    const { payload, signature } = ctx.stripe.signed(event);
    const webhook = http()
      .post('/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', signature)
      .send(payload);
    const [response] = await Promise.all([webhook, run('reconcile')]);
    expect(response.status).toBe(200);
    const order = await orderState(body.id);
    expect(order.status).toBe('PAID');
    expect(order.history.filter((row) => row.to === 'PAID')).toHaveLength(1);
  });

  it('cancels an order unpaid for thirty minutes and frees its promo code', async () => {
    const { body } = await placeOrder('PIZZA10');
    expect(body.discount).toBeGreaterThan(0);
    await age(body.id, 31);
    await run('cancel-unpaid');
    const order = await orderState(body.id);
    expect(order.status).toBe('CANCELLED');
    expect(order.history.at(-1)).toMatchObject({ from: 'CREATED', to: 'CANCELLED', actorRole: null, reason: 'unpaid' });
    expect(order.payments[0].status).toBe('CANCELED');
    expect(ctx.stripe.paymentIntents.cancel).toHaveBeenCalledWith('pi_test_1');
    expect((await ctx.prisma.promoCode.findUniqueOrThrow({ where: { code: 'PIZZA10' } })).usedCount).toBe(0);
    expect((await placeOrder('PIZZA10')).status).toBe(201);
  });

  it('marks the order paid instead of cancelling when stripe already has the money', async () => {
    const { body } = await placeOrder();
    await age(body.id, 31);
    paidInStripe();
    await run('cancel-unpaid');
    expect((await orderState(body.id)).status).toBe('PAID');
    expect(ctx.stripe.paymentIntents.cancel).not.toHaveBeenCalled();
  });

  it('keeps an order that has waited less than thirty minutes', async () => {
    const { body } = await placeOrder();
    await age(body.id, 29);
    await run('cancel-unpaid');
    expect((await orderState(body.id)).status).toBe('CREATED');
    expect(ctx.stripe.paymentIntents.cancel).not.toHaveBeenCalled();
  });

  it('keeps one scheduler of each kind however many times the app starts', async () => {
    const processor = ctx.app.get(PaymentsProcessor);
    await processor.registerSchedulers();
    await processor.registerSchedulers();
    const schedulers = await queue().getJobSchedulers();
    expect(schedulers.map((scheduler) => [scheduler.key, scheduler.every]).sort((a, b) => String(a[0]).localeCompare(String(b[0])))).toEqual([
      ['accept-timeout', 60_000],
      ['cancel-unpaid', 60_000],
      ['reconcile', 60_000],
    ]);
  });
});
