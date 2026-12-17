import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { seed } from '../prisma/seed.js';
import { tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

const KHRESHCHATYK = { lat: 50.4474, lng: 30.5223 };
const TUESDAY_NOON_KYIV = new Date('2026-12-15T10:00:00Z');

describe('stripe webhooks', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  let orderId: string;
  let total: number;

  const intentEvent = (type: string, overrides: Record<string, unknown> = {}, id = `evt_${randomUUID()}`) => ({
    id,
    object: 'event',
    type,
    data: {
      object: {
        id: 'pi_test_1',
        object: 'payment_intent',
        amount: total,
        currency: 'uah',
        metadata: { orderId },
        ...overrides,
      },
    },
  });

  const deliver = (event: Record<string, unknown>) => {
    const { payload, signature } = ctx.stripe.signed(event);
    return http()
      .post('/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', signature)
      .send(payload);
  };

  const orderState = () =>
    ctx.prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: {
        payments: true,
        refunds: true,
        history: { orderBy: { createdAt: 'asc' } },
      },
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
    const olena = await ctx.prisma.user.findUniqueOrThrow({
      where: { email: 'olena@quickbite.test' },
    });
    const restaurant = await ctx.prisma.restaurant.findUniqueOrThrow({
      where: { slug: 'napoli-pizza' },
    });
    const cola = await ctx.prisma.menuItem.findFirstOrThrow({
      where: { name: 'Cola 0.5' },
    });
    const res = await http()
      .post('/orders')
      .set('Authorization', `Bearer ${await tokenFor(ctx.app, olena)}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        restaurantId: restaurant.id,
        location: KHRESHCHATYK,
        addressText: 'Хрещатик, 22',
        items: [{ menuItemId: cola.id, quantity: 3, optionIds: [] }],
      })
      .expect(201);
    orderId = res.body.id;
    total = res.body.total;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('rejects an event with a foreign signature and changes nothing', async () => {
    const payload = JSON.stringify(intentEvent('payment_intent.succeeded'));
    const res = await http()
      .post('/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', 't=1,v1=deadbeef')
      .send(payload)
      .expect(400);
    expect(res.body.code).toBe('WEBHOOK_SIGNATURE_INVALID');
    expect((await orderState()).status).toBe('CREATED');
    expect(await ctx.prisma.stripeEvent.count()).toBe(0);
  });

  it('marks the order paid when stripe confirms the payment', async () => {
    await deliver(intentEvent('payment_intent.succeeded')).expect(200);
    const order = await orderState();
    expect(order.status).toBe('PAID');
    expect(order.paidAt).toEqual(TUESDAY_NOON_KYIV);
    expect(order.payments[0].status).toBe('SUCCEEDED');
    expect(order.history.map((row) => [row.from, row.to, row.actorRole])).toEqual([
      [null, 'CREATED', 'CLIENT'],
      ['CREATED', 'PAID', null],
    ]);
  });

  it('processes a repeated event once', async () => {
    const event = intentEvent('payment_intent.succeeded', {}, 'evt_repeated');
    await deliver(event).expect(200);
    await deliver(event).expect(200);
    expect((await orderState()).history).toHaveLength(2);
    expect(await ctx.prisma.stripeEvent.count()).toBe(1);
  });

  it('keeps the order paid when a failure event arrives after success', async () => {
    await deliver(intentEvent('payment_intent.succeeded')).expect(200);
    await deliver(intentEvent('payment_intent.payment_failed')).expect(200);
    const order = await orderState();
    expect(order.status).toBe('PAID');
    expect(order.payments[0].status).toBe('SUCCEEDED');
  });

  it('records a failed attempt and still accepts a later success', async () => {
    await deliver(intentEvent('payment_intent.payment_failed')).expect(200);
    let order = await orderState();
    expect(order.status).toBe('CREATED');
    expect(order.payments[0].status).toBe('FAILED');
    await deliver(intentEvent('payment_intent.succeeded')).expect(200);
    order = await orderState();
    expect(order.status).toBe('PAID');
    expect(order.payments[0].status).toBe('SUCCEEDED');
  });

  it('does not mark the order paid when the amount differs from the order', async () => {
    await deliver(intentEvent('payment_intent.succeeded', { amount: total - 100 })).expect(200);
    const order = await orderState();
    expect(order.status).toBe('CREATED');
    expect(order.payments[0].status).toBe('PENDING');
  });

  it('ignores a payment that is not ours', async () => {
    await deliver(intentEvent('payment_intent.succeeded', { id: 'pi_someone_else' })).expect(200);
    expect((await orderState()).status).toBe('CREATED');
  });

  it('refunds the full amount when the money arrives for an already cancelled order', async () => {
    await ctx.prisma.order.update({
      where: { id: orderId },
      data: { status: 'CANCELLED' },
    });
    await deliver(intentEvent('payment_intent.succeeded')).expect(200);
    const order = await orderState();
    expect(order.status).toBe('CANCELLED');
    expect(order.refundedTotal).toBe(total);
    expect(order.refunds).toMatchObject([{ amount: total, reason: 'late_payment', status: 'SUCCEEDED' }]);
    expect(ctx.stripe.refunds.create).toHaveBeenCalledWith(
      { payment_intent: 'pi_test_1', amount: total },
      { idempotencyKey: `refund:${order.refunds[0].id}` },
    );
  });
});
