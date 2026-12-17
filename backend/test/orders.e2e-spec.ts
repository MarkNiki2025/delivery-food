import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { RedisService } from '@/infra/redis/redis.service.js';
import { seed } from '../prisma/seed.js';
import { createClientTokens, tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

const KHRESHCHATYK = { lat: 50.4474, lng: 30.5223 };
const TUESDAY_NOON_KYIV = new Date('2026-12-15T10:00:00Z');

describe('orders', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  const tokens = new Map<string, string>();
  const ids = new Map<string, string>();
  const as = (name: string) => ({ Authorization: `Bearer ${tokens.get(name)}` });

  function napoliOrder(overrides: Record<string, unknown> = {}) {
    return {
      restaurantId: ids.get('napoli'),
      location: KHRESHCHATYK,
      addressText: 'Хрещатик, 22',
      addressApartment: '15',
      addressComment: 'Домофон не працює',
      items: [
        { menuItemId: ids.get('margherita'), quantity: 2, optionIds: [ids.get('size30'), ids.get('cheese')] },
        { menuItemId: ids.get('cola'), quantity: 1, optionIds: [] },
      ],
      ...overrides,
    };
  }

  const createOrder = (name: string, key: string, body: Record<string, unknown> = napoliOrder()) =>
    http().post('/orders').set(as(name)).set('Idempotency-Key', key).send(body);

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(TUESDAY_NOON_KYIV);
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
    for (const name of ['olena', 'admin', 'napoli', 'sakura']) {
      const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email: `${name}@quickbite.test` } });
      tokens.set(name, await tokenFor(ctx.app, user));
    }
    const [other] = await createClientTokens(ctx.app, ctx.prisma, 1);
    tokens.set('other', other);
    ids.set('napoli', (await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } })).id);
    ids.set('margherita', (await ctx.prisma.menuItem.findFirstOrThrow({ where: { name: 'Маргарита' } })).id);
    ids.set('cola', (await ctx.prisma.menuItem.findFirstOrThrow({ where: { name: 'Cola 0.5' } })).id);
    ids.set('size30', (await ctx.prisma.option.findFirstOrThrow({ where: { name: '30 см' } })).id);
    ids.set('cheese', (await ctx.prisma.option.findFirstOrThrow({ where: { name: 'Додатковий сир' } })).id);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('creates an order priced like the quote with item snapshots and history', async () => {
    const { addressText: _text, addressApartment: _apartment, addressComment: _comment, ...cart } = napoliOrder();
    const quote = await http().post('/orders/quote').set(as('olena')).send(cart).expect(200);
    const res = await createOrder('olena', randomUUID()).expect(201);
    const restaurant = await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } });
    expect(res.body).toMatchObject({
      status: 'CREATED',
      restaurantId: ids.get('napoli'),
      restaurant: {
        name: restaurant.name,
        lat: restaurant.lat,
        lng: restaurant.lng,
      },
      addressText: 'Хрещатик, 22',
      addressApartment: '15',
      subtotal: quote.body.subtotal,
      deliveryFee: quote.body.deliveryFee,
      discount: 0,
      total: quote.body.total,
    });
    expect(res.body.number).toEqual(expect.any(Number));
    expect(res.body.items[0]).toEqual({
      name: 'Маргарита',
      unitPrice: 21900,
      quantity: 2,
      options: [
        { name: '30 см', priceDelta: 0 },
        { name: 'Додатковий сир', priceDelta: 3000 },
      ],
      lineTotal: 43800,
    });
    const history = await ctx.prisma.orderStatusHistory.findMany({ where: { orderId: res.body.id } });
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ from: null, to: 'CREATED', actorRole: 'CLIENT' });
  });

  it('remembers the display currency with the server rate and keeps money in UAH', async () => {
    const fx = { base: 'UAH', date: '2026-12-15', rates: { PLN: 10.8696, EUR: 48.5583, USD: 45.3275 }, updatedAt: '' };
    await ctx.app.get(RedisService).client.set('fx:rates', JSON.stringify(fx));
    const inHryvnias = await createOrder('olena', randomUUID()).expect(201);
    const res = await createOrder('olena', randomUUID(), napoliOrder({ displayCurrency: 'EUR' })).expect(201);
    expect(res.body).toMatchObject({ displayCurrency: 'EUR', fxRate: 48.5583, total: inHryvnias.body.total });
    expect(inHryvnias.body).toMatchObject({ displayCurrency: 'UAH', fxRate: null });
  });

  it('lists only own orders newest first, page by page', async () => {
    const created: string[] = [];
    for (let minute = 0; minute < 3; minute++) {
      vi.setSystemTime(new Date(TUESDAY_NOON_KYIV.getTime() + minute * 60_000));
      created.push((await createOrder('olena', randomUUID()).expect(201)).body.id);
    }
    await createOrder('other', randomUUID()).expect(201);
    const first = await http().get('/orders').query({ limit: 2 }).set(as('olena')).expect(200);
    expect(first.body.items.map((item: { id: string }) => item.id)).toEqual([created[2], created[1]]);
    expect(first.body.items[0]).toMatchObject({
      status: 'CREATED',
      restaurant: { name: 'Napoli Pizza', slug: 'napoli-pizza' },
      itemsCount: 3,
      refundedTotal: 0,
      displayCurrency: 'UAH',
      acceptDeadline: null,
    });
    const second = await http()
      .get('/orders')
      .query({ limit: 2, cursor: first.body.nextCursor })
      .set(as('olena'))
      .expect(200);
    expect(second.body).toEqual({ items: [expect.objectContaining({ id: created[0] })], nextCursor: null });
    await ctx.prisma.order.update({ where: { id: created[1] }, data: { status: 'DELIVERED' } });
    const history = await http().get('/orders').query({ status: 'DELIVERED' }).set(as('olena')).expect(200);
    expect(history.body.items.map((item: { id: string }) => item.id)).toEqual([created[1]]);
    const active = await http().get('/orders').query({ status: 'CREATED,PAID' }).set(as('olena')).expect(200);
    expect(active.body.items.map((item: { id: string }) => item.id)).toEqual([created[2], created[0]]);
    await http().get('/orders').query({ status: 'LOST' }).set(as('olena')).expect(400);
    await http().get('/orders').set(as('napoli')).expect(403);
  });

  it('keeps the price snapshot after the menu changes', async () => {
    const created = await createOrder('olena', randomUUID()).expect(201);
    await ctx.prisma.menuItem.update({ where: { id: ids.get('margherita') }, data: { price: 99900, name: 'Нова' } });
    const res = await http().get(`/orders/${created.body.id}`).set(as('olena')).expect(200);
    expect(res.body.items[0]).toMatchObject({ name: 'Маргарита', unitPrice: 21900 });
  });

  it('returns the same order for a repeated idempotency key', async () => {
    const key = randomUUID();
    const first = await createOrder('olena', key).expect(201);
    const second = await createOrder('olena', key).expect(200);
    expect(second.body.id).toBe(first.body.id);
    expect(await ctx.prisma.order.count()).toBe(1);
  });

  it('creates one order and redeems the promo once for two parallel requests with one key', async () => {
    const key = randomUUID();
    const body = napoliOrder({ promoCode: 'PIZZA10' });
    const responses = await Promise.all([createOrder('olena', key, body), createOrder('olena', key, body)]);
    expect(responses.map((res) => res.status).sort((a, b) => a - b)).toEqual([200, 201]);
    expect(responses[0].body.id).toBe(responses[1].body.id);
    expect(await ctx.prisma.order.count()).toBe(1);
    const promo = await ctx.prisma.promoCode.findUniqueOrThrow({ where: { code: 'PIZZA10' } });
    expect(promo.usedCount).toBe(1);
  });

  it('requires a UUID idempotency key', async () => {
    const missing = await http().post('/orders').set(as('olena')).send(napoliOrder()).expect(400);
    expect(missing.body.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
    const malformed = await createOrder('olena', 'not-a-uuid').expect(400);
    expect(malformed.body.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
  });

  it('applies a promo and refuses it a second time for the same client', async () => {
    const first = await createOrder('olena', randomUUID(), napoliOrder({ promoCode: 'pizza10' })).expect(201);
    expect(first.body.discount).toBe(Math.floor(first.body.subtotal / 10));
    expect(first.body.total).toBe(first.body.subtotal + first.body.deliveryFee - first.body.discount);
    const second = await createOrder('olena', randomUUID(), napoliOrder({ promoCode: 'PIZZA10' })).expect(409);
    expect(second.body.code).toBe('PROMO_ALREADY_USED');
    expect(await ctx.prisma.order.count()).toBe(1);
  });

  it('refuses an order with a promo that does not fit', async () => {
    const res = await createOrder(
      'olena',
      randomUUID(),
      napoliOrder({ promoCode: 'WELCOME50', items: [{ menuItemId: ids.get('cola'), quantity: 1, optionIds: [] }] }),
    ).expect(422);
    expect(res.body.code).toBe('PROMO_MIN_ORDER');
    expect(await ctx.prisma.order.count()).toBe(0);
  });

  it('shows an order only to its client, its restaurant and admins', async () => {
    const created = await createOrder('olena', randomUUID()).expect(201);
    const path = `/orders/${created.body.id}`;
    await http().get(path).set(as('other')).expect(404);
    await http().get(path).set(as('sakura')).expect(404);
    await http().get(path).set(as('napoli')).expect(200);
    await http().get(path).set(as('admin')).expect(200);
    await http().get(`/orders/${randomUUID()}`).set(as('olena')).expect(404);
  });
});
