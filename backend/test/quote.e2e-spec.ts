import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { deliveryFee } from '@/common/utils/delivery.js';
import { seed } from '../prisma/seed.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

const KHRESHCHATYK = { lat: 50.4474, lng: 30.5223 };
const OBOLON = { lat: 50.501, lng: 30.498 };
const TUESDAY_NOON_KYIV = new Date('2026-12-15T10:00:00Z');
const TUESDAY_2330_KYIV = new Date('2026-12-15T21:30:00Z');

describe('order quote', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  const tokens = new Map<string, string>();
  const ids = new Map<string, string>();

  const as = (login: string) => ({ Authorization: `Bearer ${tokens.get(login)}` });

  async function login(name: string): Promise<string> {
    const res = await http()
      .post('/auth/login')
      .send({ email: `${name}@quickbite.test`, password: process.env.SEED_PASSWORD })
      .expect(200);
    return res.body.accessToken as string;
  }

  async function idOf(model: 'menuItem' | 'option' | 'restaurant', where: Record<string, string>): Promise<string> {
    const delegate = ctx.prisma[model] as unknown as {
      findFirstOrThrow(args: { where: Record<string, string> }): Promise<{ id: string }>;
    };
    return (await delegate.findFirstOrThrow({ where })).id;
  }

  function napoliCart(overrides: Record<string, unknown> = {}) {
    return {
      restaurantId: ids.get('napoli'),
      location: KHRESHCHATYK,
      items: [
        { menuItemId: ids.get('margherita'), quantity: 2, optionIds: [ids.get('size30')] },
        { menuItemId: ids.get('cola'), quantity: 1, optionIds: [] },
      ],
      ...overrides,
    };
  }

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(TUESDAY_NOON_KYIV);
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
    for (const name of ['olena', 'maksym']) tokens.set(name, await login(name));
    ids.set('napoli', await idOf('restaurant', { slug: 'napoli-pizza' }));
    ids.set('sakura', await idOf('restaurant', { slug: 'sakura' }));
    ids.set('margherita', await idOf('menuItem', { name: 'Маргарита' }));
    ids.set('cola', await idOf('menuItem', { name: 'Cola 0.5' }));
    ids.set('truffle', await idOf('menuItem', { name: 'Трюфельна' }));
    ids.set('philadelphia', await idOf('menuItem', { name: 'Філадельфія' }));
    ids.set('size30', await idOf('option', { name: '30 см' }));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('prices a Napoli cart with PIZZA10 on the server', async () => {
    const res = await http()
      .post('/orders/quote')
      .set(as('olena'))
      .send(napoliCart({ promoCode: ' pizza10 ' }))
      .expect(200);
    const napoli = await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } });
    expect(res.body.subtotal).toBe(42000);
    expect(res.body.discount).toBe(4200);
    expect(res.body.deliveryFee).toBe(deliveryFee(res.body.distanceM, napoli.deliveryBaseFee, napoli.deliveryPerKmFee));
    expect(res.body.total).toBe(42000 + res.body.deliveryFee - 4200);
    expect(res.body.promo).toEqual({ code: 'PIZZA10', applied: true, discount: 4200 });
    expect(res.body.lines.map((line: { name: string; lineTotal: number }) => [line.name, line.lineTotal])).toEqual([
      ['Маргарита', 37800],
      ['Cola 0.5', 4200],
    ]);
    expect(res.body.etaMinutes).toBeGreaterThan(napoli.avgPrepMinutes);
  });

  it('refuses any price sent by the client', async () => {
    const res = await http()
      .post('/orders/quote')
      .set(as('olena'))
      .send(napoliCart({ total: 1 }))
      .expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });

  it('rejects an address outside the delivery radius', async () => {
    const res = await http()
      .post('/orders/quote')
      .set(as('olena'))
      .send(napoliCart({ location: OBOLON }))
      .expect(422);
    expect(res.body.code).toBe('OUT_OF_DELIVERY_ZONE');
    expect(res.body.details.radiusM).toBe(5000);
    expect(res.body.details.distanceM).toBeGreaterThan(5000);
  });

  it('names stop-listed items so the cart can drop them', async () => {
    const res = await http()
      .post('/orders/quote')
      .set(as('olena'))
      .send(napoliCart({ items: [{ menuItemId: ids.get('truffle'), quantity: 1, optionIds: [] }] }))
      .expect(422);
    expect(res.body.code).toBe('ITEM_UNAVAILABLE');
    expect(res.body.details.menuItemIds).toEqual([ids.get('truffle')]);
  });

  it('treats a dish of another restaurant as unavailable', async () => {
    const res = await http()
      .post('/orders/quote')
      .set(as('olena'))
      .send(napoliCart({ items: [{ menuItemId: ids.get('philadelphia'), quantity: 1, optionIds: [] }] }))
      .expect(422);
    expect(res.body.code).toBe('ITEM_UNAVAILABLE');
  });

  it('rejects margherita without the required size', async () => {
    const res = await http()
      .post('/orders/quote')
      .set(as('olena'))
      .send(napoliCart({ items: [{ menuItemId: ids.get('margherita'), quantity: 1, optionIds: [] }] }))
      .expect(422);
    expect(res.body.code).toBe('INVALID_OPTIONS');
  });

  it('reports a promo that does not fit without failing the quote', async () => {
    const sakuraCart = {
      restaurantId: ids.get('sakura'),
      location: KHRESHCHATYK,
      items: [{ menuItemId: ids.get('philadelphia'), quantity: 1, optionIds: [] }],
    };
    const wrongRestaurant = await http()
      .post('/orders/quote')
      .set(as('olena'))
      .send({ ...sakuraCart, promoCode: 'PIZZA10' })
      .expect(200);
    expect(wrongRestaurant.body.promo).toEqual({ code: 'PIZZA10', applied: false, error: 'PROMO_WRONG_RESTAURANT' });
    expect(wrongRestaurant.body.discount).toBe(0);
    const unknown = await http()
      .post('/orders/quote')
      .set(as('olena'))
      .send({ ...sakuraCart, promoCode: 'NOPE' })
      .expect(200);
    expect(unknown.body.promo).toEqual({ code: 'NOPE', applied: false, error: 'PROMO_NOT_FOUND' });
  });

  it('reports a promo this client already used', async () => {
    const olena = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'olena@quickbite.test' } });
    const promo = await ctx.prisma.promoCode.findUniqueOrThrow({ where: { code: 'PIZZA10' } });
    await ctx.prisma.promoRedemption.create({
      data: { promoCodeId: promo.id, userId: olena.id, orderId: randomUUID() },
    });
    const res = await http()
      .post('/orders/quote')
      .set(as('olena'))
      .send(napoliCart({ promoCode: 'PIZZA10' }))
      .expect(200);
    expect(res.body.promo).toEqual({ code: 'PIZZA10', applied: false, error: 'PROMO_ALREADY_USED' });
  });

  it('refuses a closed restaurant', async () => {
    vi.setSystemTime(TUESDAY_2330_KYIV);
    tokens.set('olena', await login('olena'));
    const res = await http().post('/orders/quote').set(as('olena')).send(napoliCart()).expect(422);
    expect(res.body.code).toBe('RESTAURANT_CLOSED');
  });

  it('refuses a restaurant that stopped accepting orders', async () => {
    await ctx.prisma.restaurant.update({ where: { slug: 'napoli-pizza' }, data: { isAcceptingOrders: false } });
    const res = await http().post('/orders/quote').set(as('olena')).send(napoliCart()).expect(422);
    expect(res.body.code).toBe('RESTAURANT_NOT_ACCEPTING');
  });

  it('returns 404 for an unknown restaurant', async () => {
    await http()
      .post('/orders/quote')
      .set(as('olena'))
      .send(napoliCart({ restaurantId: randomUUID() }))
      .expect(404);
  });

  it('is only for clients', async () => {
    await http().post('/orders/quote').set(as('maksym')).send(napoliCart()).expect(403);
    await http().post('/orders/quote').send(napoliCart()).expect(401);
  });
});
