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

  it('hashes the seed password', async () => {
    await seed(ctx.prisma);
    const olena = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'olena@quickbite.test' } });
    expect(olena.passwordHash).not.toBe(process.env.SEED_PASSWORD);
    expect(await verify(olena.passwordHash, process.env.SEED_PASSWORD!)).toBe(true);
  });
});
