import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { seed } from '../prisma/seed.js';
import { tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { useRealisticHours } from './utils/opening-hours.js';
import { resetDb } from './utils/reset-db.js';

const KHRESHCHATYK = { lat: 50.4474, lng: 30.5223 };

describe('courier balance', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = (name: string) => ({ Authorization: `Bearer ${tokens.get(name)}` });
  let maksymId: string;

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

  const pickedUpOrder = async () => {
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
    const payment = await ctx.prisma.payment.findFirstOrThrow({ where: { orderId: res.body.id } });
    await succeed(payment.stripePaymentIntentId, res.body.total);
    await ctx.prisma.order.update({
      where: { id: res.body.id },
      data: { status: 'PICKED_UP', courierId: maksymId, courierEarning: 4200 },
    });
    await ctx.prisma.courierProfile.update({ where: { userId: maksymId }, data: { activeOrderId: res.body.id } });
    return res.body.id as string;
  };

  const balance = async () =>
    (await ctx.prisma.courierProfile.findUniqueOrThrow({ where: { userId: maksymId } })).balance;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    ctx.stripe.reset();
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
    await useRealisticHours(ctx.prisma);
    for (const name of ['olena', 'maksym']) {
      const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email: `${name}@quickbite.test` } });
      tokens.set(name, await tokenFor(ctx.app, user));
      if (name === 'maksym') maksymId = user.id;
    }
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('adds the earning on delivery and shows it in today earnings', async () => {
    const orderId = await pickedUpOrder();

    await http().post(`/courier/orders/${orderId}/deliver`).set(as('maksym')).expect(200);
    await http().post(`/courier/orders/${orderId}/deliver`).set(as('maksym')).expect(409);

    expect(await balance()).toBe(4200);
    await http().get('/courier/earnings').set(as('olena')).expect(403);
    const res = await http().get('/courier/earnings').set(as('maksym')).expect(200);
    expect(res.body).toMatchObject({
      balance: 4200,
      today: { earnings: 4200, tips: 0, deliveries: 1 },
      week: { earnings: 4200, tips: 0, deliveries: 1 },
      recent: [{ orderId, earning: 4200, tip: 0 }],
    });
  });

  it('adds a tip to the balance once even if the webhook comes twice', async () => {
    const orderId = await pickedUpOrder();
    await http().post(`/courier/orders/${orderId}/deliver`).set(as('maksym')).expect(200);
    await http().post(`/orders/${orderId}/tip`).set(as('olena')).send({ amount: 5000 }).expect(201);
    const tip = await ctx.prisma.payment.findUniqueOrThrow({ where: { orderId_type: { orderId, type: 'TIP' } } });

    await succeed(tip.stripePaymentIntentId, 5000);
    await succeed(tip.stripePaymentIntentId, 5000);

    expect(await balance()).toBe(4200 + 5000);
    const res = await http().get('/courier/earnings').set(as('maksym')).expect(200);
    expect(res.body.today).toEqual({ earnings: 4200, tips: 5000, deliveries: 1 });
    expect(res.body.recent[0]).toMatchObject({ orderId, earning: 4200, tip: 5000 });
  });
});
