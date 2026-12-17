import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';
import request from 'supertest';
import { seed } from '../prisma/seed.js';
import { createClientTokens, tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

const KHRESHCHATYK = { lat: 50.4474, lng: 30.5223 };
const TUESDAY_NOON_KYIV = new Date('2026-12-15T10:00:00Z');

describe('refunds', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = (name: string) => ({ Authorization: `Bearer ${tokens.get(name)}` });
  let restaurantId: string;
  let colaId: string;

  const placeOrder = async (promoCode?: string) => {
    const res = await http()
      .post('/orders')
      .set(as('olena'))
      .set('Idempotency-Key', randomUUID())
      .send({
        restaurantId,
        location: KHRESHCHATYK,
        addressText: 'Хрещатик, 22',
        items: [{ menuItemId: colaId, quantity: 6, optionIds: [] }],
        promoCode,
      })
      .expect(201);
    return res.body as { id: string; total: number };
  };

  const deliver = (event: Record<string, unknown>) => {
    const { payload, signature } = ctx.stripe.signed(event);
    return http()
      .post('/payments/webhook')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', signature)
      .send(payload)
      .expect(200);
  };

  const pay = async (order: { id: string; total: number }) => {
    const payment = await ctx.prisma.payment.findFirstOrThrow({ where: { orderId: order.id } });
    await deliver({
      id: `evt_${randomUUID()}`,
      object: 'event',
      type: 'payment_intent.succeeded',
      data: {
        object: { id: payment.stripePaymentIntentId, object: 'payment_intent', amount: order.total, currency: 'uah' },
      },
    });
  };

  const paidOrder = async (promoCode?: string) => {
    const order = await placeOrder(promoCode);
    await pay(order);
    return order;
  };

  const refund = (orderId: string, body: Record<string, unknown>, who = 'admin') =>
    http().post(`/admin/orders/${orderId}/refunds`).set(as(who)).send(body);

  const orderState = (orderId: string) =>
    ctx.prisma.order.findUniqueOrThrow({
      where: { id: orderId },
      include: { payments: true, refunds: { orderBy: { createdAt: 'asc' } }, history: { orderBy: { createdAt: 'asc' } } },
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
    for (const name of ['olena', 'admin', 'napoli']) {
      const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email: `${name}@quickbite.test` } });
      tokens.set(name, await tokenFor(ctx.app, user));
    }
    tokens.set('other', (await createClientTokens(ctx.app, ctx.prisma, 1))[0]);
    restaurantId = (await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } })).id;
    colaId = (await ctx.prisma.menuItem.findFirstOrThrow({ where: { name: 'Cola 0.5' } })).id;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  describe('partial refunds by admin', () => {
    it('adds up several partial refunds and logs who made them', async () => {
      const order = await paidOrder();
      for (const reason of ['cold pizza', 'missing sauce', 'late']) {
        const res = await refund(order.id, { amount: 1000, reason }).expect(201);
        expect(res.body).toMatchObject({ amount: 1000, reason, status: 'SUCCEEDED' });
      }
      const state = await orderState(order.id);
      expect(state.status).toBe('PAID');
      expect(state.refundedTotal).toBe(3000);
      expect(state.refunds.map((row) => row.reason)).toEqual(['cold pizza', 'missing sauce', 'late']);
      expect(ctx.stripe.refunds.create).toHaveBeenCalledTimes(3);
      const actions = await ctx.prisma.adminAction.findMany({ where: { targetId: order.id } });
      expect(actions).toHaveLength(3);
      expect(actions[0]).toMatchObject({ action: 'order.refund', targetType: 'order' });
    });

    it('lets only one of two simultaneous refunds pass when together they exceed the payment', async () => {
      const order = await paidOrder();
      const amount = Math.ceil(order.total * 0.6);
      const results = await Promise.all([refund(order.id, { amount, reason: 'a' }), refund(order.id, { amount, reason: 'b' })]);
      expect(results.map((res) => res.status).sort((a, b) => a - b)).toEqual([201, 409]);
      expect(results.find((res) => res.status === 409)!.body.code).toBe('REFUND_EXCEEDS_PAID');
      expect((await orderState(order.id)).refundedTotal).toBe(amount);
    });

    it('refuses to refund more than was paid', async () => {
      const order = await paidOrder();
      const res = await refund(order.id, { amount: order.total + 1, reason: 'too much' }).expect(409);
      expect(res.body.code).toBe('REFUND_EXCEEDS_PAID');
      await refund(order.id, { amount: order.total, reason: 'all of it' }).expect(201);
    });

    it('refuses to refund an order that was never paid', async () => {
      const order = await placeOrder();
      const res = await refund(order.id, { amount: 100, reason: 'nothing to return' }).expect(409);
      expect(res.body.code).toBe('REFUND_EXCEEDS_PAID');
      expect(ctx.stripe.refunds.create).not.toHaveBeenCalled();
    });

    it('rolls the refunded total back when stripe refuses the refund', async () => {
      const order = await paidOrder();
      ctx.stripe.refunds.create.mockRejectedValueOnce(
        new Stripe.errors.StripeInvalidRequestError({ message: 'charge already refunded', type: 'invalid_request_error' }),
      );
      const res = await refund(order.id, { amount: 1000, reason: 'try' }).expect(502);
      expect(res.body.code).toBe('REFUND_FAILED');
      const state = await orderState(order.id);
      expect(state.refundedTotal).toBe(0);
      expect(state.refunds).toMatchObject([{ amount: 1000, status: 'FAILED' }]);
    });

    it('allows refunds only to admins', async () => {
      const order = await paidOrder();
      await refund(order.id, { amount: 100, reason: 'mine' }, 'olena').expect(403);
      await refund(order.id, { amount: 100, reason: 'mine' }, 'napoli').expect(403);
    });

    it('validates the amount and the reason', async () => {
      const order = await paidOrder();
      await refund(order.id, { amount: 0, reason: 'zero' }).expect(400);
      await refund(order.id, { amount: 10.5, reason: 'kopecks are whole' }).expect(400);
      await refund(order.id, { amount: 100 }).expect(400);
    });

    it('takes the final status from stripe when the refund was still pending', async () => {
      const order = await paidOrder();
      ctx.stripe.refunds.create.mockResolvedValueOnce({
        id: 're_pending',
        amount: 1000,
        payment_intent: 'pi_test_1',
        status: 'pending',
      } as never);
      await refund(order.id, { amount: 1000, reason: 'bank is slow' }).expect(201);
      expect((await orderState(order.id)).refunds[0].status).toBe('PENDING');

      await deliver({
        id: 'evt_refund_failed',
        object: 'event',
        type: 'refund.updated',
        data: { object: { id: 're_pending', object: 'refund', amount: 1000, status: 'failed' } },
      });
      const state = await orderState(order.id);
      expect(state.refunds[0].status).toBe('FAILED');
      expect(state.refundedTotal).toBe(0);
    });
  });

  describe('cancellation by client', () => {
    it('cancels a paid order, refunds it in full and frees the promo code', async () => {
      const order = await paidOrder('PIZZA10');
      const res = await http().post(`/orders/${order.id}/cancel`).set(as('olena')).expect(200);
      expect(res.body).toMatchObject({ status: 'CANCELLED', refundedTotal: order.total });
      const reloaded = await http().get(`/orders/${order.id}`).set(as('olena')).expect(200);
      expect(reloaded.body.refundedTotal).toBe(order.total);
      const state = await orderState(order.id);
      expect(state.refundedTotal).toBe(order.total);
      expect(state.refunds).toMatchObject([{ amount: order.total, reason: 'client_cancelled', status: 'SUCCEEDED' }]);
      expect(state.history.at(-1)).toMatchObject({ from: 'PAID', to: 'CANCELLED', actorRole: 'CLIENT' });
      expect((await ctx.prisma.promoCode.findUniqueOrThrow({ where: { code: 'PIZZA10' } })).usedCount).toBe(0);
    });

    it('cancels an unpaid order together with its stripe payment', async () => {
      const order = await placeOrder('PIZZA10');
      await http().post(`/orders/${order.id}/cancel`).set(as('olena')).expect(200);
      const state = await orderState(order.id);
      expect(state.status).toBe('CANCELLED');
      expect(state.payments[0].status).toBe('CANCELED');
      expect(state.refunds).toEqual([]);
      expect(ctx.stripe.paymentIntents.cancel).toHaveBeenCalledWith('pi_test_1');
      expect((await ctx.prisma.promoCode.findUniqueOrThrow({ where: { code: 'PIZZA10' } })).usedCount).toBe(0);
    });

    it('does not let the client cancel once the restaurant accepted the order', async () => {
      const order = await paidOrder();
      await ctx.prisma.order.update({ where: { id: order.id }, data: { status: 'ACCEPTED' } });
      const res = await http().post(`/orders/${order.id}/cancel`).set(as('olena')).expect(409);
      expect(res.body.code).toBe('ORDER_NOT_CANCELLABLE');
      expect(ctx.stripe.refunds.create).not.toHaveBeenCalled();
    });

    it('hides other clients orders', async () => {
      const order = await paidOrder();
      await http().post(`/orders/${order.id}/cancel`).set(as('other')).expect(404);
      expect((await orderState(order.id)).status).toBe('PAID');
    });

    it('refunds once when the client cancels twice at the same time', async () => {
      const order = await paidOrder();
      const results = await Promise.all([
        http().post(`/orders/${order.id}/cancel`).set(as('olena')),
        http().post(`/orders/${order.id}/cancel`).set(as('olena')),
      ]);
      expect(results.map((res) => res.status).sort((a, b) => a - b)).toEqual([200, 409]);
      expect(ctx.stripe.refunds.create).toHaveBeenCalledTimes(1);
      expect((await orderState(order.id)).refundedTotal).toBe(order.total);
    });
  });
});
