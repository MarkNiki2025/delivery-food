import { seed } from '../prisma/seed.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

describe('payment models', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let orderId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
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
      },
    });
    orderId = order.id;
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('starts an order with nothing refunded and not paid', async () => {
    const order = await ctx.prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    expect(order.refundedTotal).toBe(0);
    expect(order.paidAt).toBeNull();
  });

  it('never stores refunds above the order total', async () => {
    await expect(ctx.prisma.order.update({ where: { id: orderId }, data: { refundedTotal: 22901 } })).rejects.toThrow(
      /Order_refunded_range/,
    );
    await expect(ctx.prisma.order.update({ where: { id: orderId }, data: { refundedTotal: -1 } })).rejects.toThrow(
      /Order_refunded_range/,
    );
    await ctx.prisma.order.update({ where: { id: orderId }, data: { refundedTotal: 22900 } });
  });

  it('keeps one order payment and one tip per order', async () => {
    const payment = (type: 'ORDER' | 'TIP', intent: string) =>
      ctx.prisma.payment.create({ data: { orderId, type, stripePaymentIntentId: intent, amount: 22900 } });
    await payment('ORDER', 'pi_1');
    await payment('TIP', 'pi_2');
    await expect(payment('ORDER', 'pi_3')).rejects.toMatchObject({ code: 'P2002' });
    await expect(payment('TIP', 'pi_1')).rejects.toMatchObject({ code: 'P2002' });
    expect((await ctx.prisma.payment.findFirstOrThrow({ where: { type: 'ORDER' } })).status).toBe('PENDING');
  });

  it('rejects payments and refunds that are not positive', async () => {
    await expect(
      ctx.prisma.payment.create({ data: { orderId, type: 'ORDER', stripePaymentIntentId: 'pi_0', amount: 0 } }),
    ).rejects.toThrow(/Payment_amount_positive/);
    const payment = await ctx.prisma.payment.create({
      data: { orderId, type: 'ORDER', stripePaymentIntentId: 'pi_1', amount: 22900 },
    });
    await expect(
      ctx.prisma.refund.create({ data: { orderId, paymentId: payment.id, amount: 0, reason: 'test' } }),
    ).rejects.toThrow(/Refund_amount_positive/);
  });

  it('stores each stripe event id once', async () => {
    await ctx.prisma.stripeEvent.create({ data: { id: 'evt_1', type: 'payment_intent.succeeded' } });
    await expect(
      ctx.prisma.stripeEvent.create({ data: { id: 'evt_1', type: 'payment_intent.succeeded' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });
});
