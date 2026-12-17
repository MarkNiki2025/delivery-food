import { verify } from 'argon2';
import { seed } from '../prisma/seed.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

describe('seed', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  async function countByRole() {
    const groups = await ctx.prisma.user.groupBy({ by: ['role'], _count: { _all: true } });
    return Object.fromEntries(groups.map((group) => [group.role, group._count._all]));
  }

  it('creates accounts for every role', async () => {
    await seed(ctx.prisma);
    expect(await countByRole()).toEqual({ ADMIN: 1, CLIENT: 1, RESTAURANT: 8, COURIER: 5 });
  });

  it('is safe to run twice', async () => {
    await seed(ctx.prisma);
    await seed(ctx.prisma);
    expect(await ctx.prisma.user.count()).toBe(15);
  });

  it('gives every courier an offline profile without an order', async () => {
    await seed(ctx.prisma);
    await seed(ctx.prisma);
    const profiles = await ctx.prisma.courierProfile.findMany();
    expect(profiles).toHaveLength(5);
    expect(profiles.every((profile) => !profile.isOnline && profile.activeOrderId === null)).toBe(true);
  });

  it('hashes the seed password', async () => {
    await seed(ctx.prisma);
    const olena = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'olena@quickbite.test' } });
    expect(olena.passwordHash).not.toBe(process.env.SEED_PASSWORD);
    expect(await verify(olena.passwordHash, process.env.SEED_PASSWORD!)).toBe(true);
  });

  it('creates eight restaurants with hours for every weekday', async () => {
    await seed(ctx.prisma);
    const restaurants = await ctx.prisma.restaurant.findMany({ include: { openingHours: true } });
    expect(restaurants).toHaveLength(8);
    for (const restaurant of restaurants) {
      expect(new Set(restaurant.openingHours.map((row) => row.weekday))).toEqual(new Set([1, 2, 3, 4, 5, 6, 7]));
    }
  });

  it('gives margherita a required size group and optional toppings', async () => {
    await seed(ctx.prisma);
    const margherita = await ctx.prisma.menuItem.findFirstOrThrow({
      where: { name: 'Маргарита', restaurant: { slug: 'napoli-pizza' } },
      include: { optionGroups: { include: { options: true }, orderBy: { sortOrder: 'asc' } } },
    });
    expect(margherita.price).toBe(18900);
    expect(margherita.optionGroups.map((group) => [group.isRequired, group.minSelect, group.maxSelect])).toEqual([
      [true, 1, 1],
      [false, 0, 3],
    ]);
    const truffle = await ctx.prisma.menuItem.findFirstOrThrow({ where: { name: 'Трюфельна' } });
    expect(truffle.isAvailable).toBe(false);
  });

  it('does not duplicate menus or hours when run twice', async () => {
    await seed(ctx.prisma);
    const counts = async () => [
      await ctx.prisma.restaurant.count(),
      await ctx.prisma.openingHours.count(),
      await ctx.prisma.menuCategory.count(),
      await ctx.prisma.menuItem.count(),
      await ctx.prisma.option.count(),
    ];
    const first = await counts();
    await seed(ctx.prisma);
    expect(await counts()).toEqual(first);
  });

  it('fills the postgis location from lat and lng', async () => {
    await seed(ctx.prisma);
    const [row] = await ctx.prisma.$queryRaw<{ distance: number }[]>`
      SELECT round(ST_Distance(location, ST_SetSRID(ST_MakePoint(30.5223, 50.4474), 4326)::geography))::int AS distance
      FROM "Restaurant" WHERE slug = 'napoli-pizza'`;
    expect(row.distance).toBeGreaterThan(0);
    expect(row.distance).toBeLessThan(1_000);
  });

  it('creates demo promo codes once', async () => {
    await seed(ctx.prisma);
    await seed(ctx.prisma);
    const codes = await ctx.prisma.promoCode.findMany({ orderBy: { code: 'asc' } });
    expect(codes.map((code) => code.code)).toEqual(['EXPIRED', 'PIZZA10', 'WELCOME50']);
    const napoli = await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } });
    expect(codes.find((code) => code.code === 'PIZZA10')).toMatchObject({
      type: 'PERCENT',
      value: 10,
      minOrderAmount: 20000,
      restaurantId: napoli.id,
    });
    expect(codes.find((code) => code.code === 'EXPIRED')!.validTo.getTime()).toBeLessThan(Date.now());
  });

  it('refuses to count promo usage above the limit', async () => {
    await seed(ctx.prisma);
    await expect(
      ctx.prisma.promoCode.update({ where: { code: 'PIZZA10' }, data: { usedCount: 101 } }),
    ).rejects.toThrow();
  });

  it('keeps the Obolon restaurant out of reach of Khreshchatyk', async () => {
    await seed(ctx.prisma);
    const rows = await ctx.prisma.$queryRaw<{ slug: string }[]>`
      SELECT slug FROM "Restaurant"
      WHERE NOT ST_DWithin(location, ST_SetSRID(ST_MakePoint(30.5223, 50.4474), 4326)::geography, "deliveryRadiusM")`;
    expect(rows.map((row) => row.slug)).toEqual(['taco-loco']);
  });
});
