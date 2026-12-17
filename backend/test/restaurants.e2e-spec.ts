import request from 'supertest';
import { deliveryFee } from '@/common/utils/delivery.js';
import { seed } from '../prisma/seed.js';
import { createTestApp } from './utils/create-test-app.js';
import { useRealisticHours } from './utils/opening-hours.js';
import { resetDb } from './utils/reset-db.js';

type Card = {
  id: string;
  slug: string;
  cuisine: string;
  ratingAvg: number;
  isOpen: boolean;
  distanceM: number | null;
  deliveryFee: number | null;
  eta: { min: number; max: number } | null;
};

const KHRESHCHATYK = { lat: 50.4474, lng: 30.5223 };
const TUESDAY_NOON_KYIV = new Date('2026-12-15T10:00:00Z');
const WEDNESDAY_0130_KYIV = new Date('2026-12-15T23:30:00Z');

describe('restaurants', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());

  async function listAll(query: Record<string, unknown>): Promise<Card[]> {
    const cards: Card[] = [];
    let cursor: string | null = null;
    do {
      const res: request.Response = await http()
        .get('/restaurants')
        .query({ ...query, ...(cursor ? { cursor } : {}) })
        .expect(200);
      cards.push(...(res.body.items as Card[]));
      cursor = res.body.nextCursor;
    } while (cursor);
    return cards;
  }

  beforeAll(async () => {
    ctx = await createTestApp();
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
    await useRealisticHours(ctx.prisma);
  });

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(TUESDAY_NOON_KYIV);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('pages by distance without gaps or duplicates', async () => {
    const cards = await listAll({ ...KHRESHCHATYK, limit: 3 });
    const distances = cards.map((card) => card.distanceM ?? -1);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(new Set(cards.map((card) => card.id)).size).toBe(cards.length);
    expect(cards).toHaveLength(7);
  });

  it('hides restaurants whose radius does not reach the address', async () => {
    const cards = await listAll(KHRESHCHATYK);
    expect(cards.map((card) => card.slug)).not.toContain('taco-loco');
  });

  it('lists every restaurant by rating when no address is given', async () => {
    const cards = await listAll({ limit: 3 });
    expect(cards).toHaveLength(8);
    const ratings = cards.map((card) => card.ratingAvg);
    expect(ratings).toEqual([...ratings].sort((a, b) => b - a));
    expect(cards.every((card) => card.distanceM === null && card.deliveryFee === null && card.eta === null)).toBe(true);
  });

  it('rejects a distance cursor reused with another address', async () => {
    const first = await http()
      .get('/restaurants')
      .query({ ...KHRESHCHATYK, limit: 2 })
      .expect(200);
    const res = await http()
      .get('/restaurants')
      .query({ lat: 50.45, lng: 30.5, limit: 2, cursor: first.body.nextCursor })
      .expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });

  it('filters open now using restaurant timezone', async () => {
    vi.setSystemTime(WEDNESDAY_0130_KYIV);
    const cards = await listAll({ ...KHRESHCHATYK, openNow: true });
    expect(cards.map((card) => card.slug)).toEqual(['sakura']);
    expect(cards[0].isOpen).toBe(true);
  });

  it('marks closed restaurants without filtering them out', async () => {
    vi.setSystemTime(WEDNESDAY_0130_KYIV);
    const cards = await listAll(KHRESHCHATYK);
    expect(cards.find((card) => card.slug === 'napoli-pizza')?.isOpen).toBe(false);
  });

  it('finds a restaurant by dish name, case-insensitive', async () => {
    const cards = await listAll({ q: 'маргарита' });
    expect(cards.map((card) => card.slug)).toEqual(['napoli-pizza']);
  });

  it('filters by cuisine', async () => {
    const cards = await listAll({ ...KHRESHCHATYK, cuisine: 'SUSHI' });
    expect(cards.map((card) => card.slug)).toEqual(['sakura']);
  });

  it('filters by max eta consistently with the card eta', async () => {
    const all = await listAll(KHRESHCHATYK);
    const fast = await listAll({ ...KHRESHCHATYK, maxEta: 30 });
    expect(fast.length).toBeGreaterThan(0);
    expect(fast.length).toBeLessThan(all.length);
    expect(fast.every((card) => card.eta!.min <= 30)).toBe(true);
    const fastIds = new Set(fast.map((card) => card.id));
    expect(all.filter((card) => card.eta!.min <= 30).every((card) => fastIds.has(card.id))).toBe(true);
  });

  it('quotes delivery fee consistent with deliveryFee()', async () => {
    const cards = await listAll(KHRESHCHATYK);
    const restaurants = await ctx.prisma.restaurant.findMany();
    for (const card of cards) {
      const restaurant = restaurants.find((row) => row.id === card.id)!;
      expect(card.deliveryFee).toBe(
        deliveryFee(card.distanceM!, restaurant.deliveryBaseFee, restaurant.deliveryPerKmFee),
      );
    }
  });

  it('rejects distance sort and max eta without an address', async () => {
    await http().get('/restaurants').query({ sort: 'distance' }).expect(400);
    await http().get('/restaurants').query({ maxEta: 30 }).expect(400);
  });

  it('requires both lat and lng', async () => {
    const res = await http().get('/restaurants').query({ lat: 50.4474 }).expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
  });

  it('returns restaurant with menu, options and stop-listed items', async () => {
    const res = await http().get('/restaurants/napoli-pizza').query(KHRESHCHATYK).expect(200);
    expect(res.body.closesAt).toBe('23:00');
    expect(res.body.openingHours).toHaveLength(7);
    expect(res.body.distanceM).toBeGreaterThan(0);
    expect(res.body.categories.map((category: { name: string }) => category.name)).toEqual([
      'Піци',
      'Закуски',
      'Напої',
      'Десерти',
    ]);
    const pizzas = res.body.categories[0].items as { name: string; isAvailable: boolean; optionGroups: unknown[] }[];
    expect(pizzas.find((item) => item.name === 'Трюфельна')?.isAvailable).toBe(false);
    expect(pizzas.find((item) => item.name === 'Маргарита')?.optionGroups).toHaveLength(2);
  });

  it('shows no delivery fee or eta for an address outside the delivery radius', async () => {
    const res = await http().get('/restaurants/taco-loco').query(KHRESHCHATYK).expect(200);
    expect(res.body.distanceM).toBeGreaterThan(res.body.deliveryRadiusM);
    expect(res.body.deliveryFee).toBeNull();
    expect(res.body.eta).toBeNull();
  });

  it('returns 404 for unknown slug', async () => {
    const res = await http().get('/restaurants/nope').expect(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });
});
