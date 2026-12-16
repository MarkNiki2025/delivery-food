import request from 'supertest';
import { seed } from '../prisma/seed.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

describe('roles and pagination', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());

  async function loginAs(email: string): Promise<string> {
    const res = await http().post('/auth/login').send({ email, password: process.env.SEED_PASSWORD }).expect(200);
    return res.body.accessToken as string;
  }

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('client gets 403 on admin route', async () => {
    const token = await loginAs('olena@quickbite.test');
    const res = await http().get('/users').set('Authorization', `Bearer ${token}`).expect(403);
    expect(res.body.code).toBe('FORBIDDEN');
  });

  it('admin pages through users without gaps or duplicates', async () => {
    const token = await loginAs('admin@quickbite.test');
    const seen: string[] = [];
    let cursor: string | null = null;
    do {
      const res: request.Response = await http()
        .get('/users')
        .query({ limit: 4, ...(cursor ? { cursor } : {}) })
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(res.body.items.length).toBeLessThanOrEqual(4);
      expect(res.body.items[0].passwordHash).toBeUndefined();
      seen.push(...res.body.items.map((u: { id: string }) => u.id));
      cursor = res.body.nextCursor;
    } while (cursor);
    expect(seen).toHaveLength(15);
    expect(new Set(seen).size).toBe(15);
  });

  it('rejects invalid cursor and limit', async () => {
    const token = await loginAs('admin@quickbite.test');
    const bad = await http().get('/users').query({ cursor: 'garbage' }).set('Authorization', `Bearer ${token}`).expect(400);
    expect(bad.body.code).toBe('VALIDATION_FAILED');
    await http().get('/users').query({ limit: 101 }).set('Authorization', `Bearer ${token}`).expect(400);
  });

  it('anonymous gets 401 on protected route', async () => {
    const res = await http().get('/users').expect(401);
    expect(res.body.code).toBe('UNAUTHORIZED');
  });

  it('public routes stay open', async () => {
    await http().get('/health').expect(200);
    await http().post('/auth/refresh').expect(401);
  });
});
