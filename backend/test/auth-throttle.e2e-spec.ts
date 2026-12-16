import request from 'supertest';
import { RedisService } from '@/infra/redis/redis.service.js';

process.env.AUTH_THROTTLE_LIMIT = '10';
const { createTestApp } = await import('./utils/create-test-app.js');

describe('auth rate limit', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    ctx = await createTestApp();
    await ctx.app.get(RedisService).client.flushdb();
  });

  afterAll(async () => {
    await ctx.app.get(RedisService).client.flushdb();
    await ctx.app.close();
  });

  it('returns 429 after 10 requests per minute', async () => {
    const send = () =>
      request(ctx.app.getHttpServer()).post('/auth/login').send({ email: 'z@test.dev', password: 'Secret123!' });
    for (let i = 0; i < 10; i++) {
      expect((await send()).status).toBe(401);
    }
    const blocked = await send().expect(429);
    expect(blocked.body.code).toBe('RATE_LIMITED');
  });

  it('does not apply the strict limit to session refresh', async () => {
    await ctx.app.get(RedisService).client.flushdb();
    for (let i = 0; i < 15; i++) {
      expect((await request(ctx.app.getHttpServer()).post('/auth/refresh')).status).toBe(401);
    }
  });
});
