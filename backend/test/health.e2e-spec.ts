import request from 'supertest';
import { createTestApp } from './utils/create-test-app.js';

describe('health', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('reports database and redis up', async () => {
    const res = await request(ctx.app.getHttpServer()).get('/health').expect(200);
    expect(res.body.info.database.status).toBe('up');
    expect(res.body.info.redis.status).toBe('up');
  });

  it('returns unified error shape with request id', async () => {
    const res = await request(ctx.app.getHttpServer())
      .get('/nope')
      .set('x-request-id', 'test-req-1')
      .expect(404);
    expect(res.body).toMatchObject({ code: 'NOT_FOUND', requestId: 'test-req-1' });
    expect(res.headers['x-request-id']).toBe('test-req-1');
  });

  it('generates request id when header is missing', async () => {
    const res = await request(ctx.app.getHttpServer()).get('/nope').expect(404);
    expect(res.body.requestId).toEqual(expect.any(String));
    expect(res.body.requestId).toBe(res.headers['x-request-id']);
  });
});
