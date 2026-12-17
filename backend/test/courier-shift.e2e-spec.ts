import request from 'supertest';
import { RedisService } from '@/infra/redis/redis.service.js';
import { seed } from '../prisma/seed.js';
import { tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

const KHRESHCHATYK = { lat: 50.4474, lng: 30.5223 };

describe('courier shift', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  const tokens = new Map<string, string>();
  const as = (name: string) => ({ Authorization: `Bearer ${tokens.get(name)}` });

  beforeAll(async () => {
    ctx = await createTestApp();
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
    for (const name of ['maksym', 'olena']) {
      const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email: `${name}@quickbite.test` } });
      tokens.set(name, await tokenFor(ctx.app, user));
    }
  });

  beforeEach(async () => {
    const redis = ctx.app.get(RedisService).client;
    const keys = await redis.keys('courier*');
    if (keys.length > 0) await redis.del(...keys);
    await ctx.prisma.courierProfile.updateMany({ data: { isOnline: false, activeOrderId: null } });
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('goes online, reports a position and sees it in its status', async () => {
    await http().post('/courier/online').set(as('maksym')).expect(204);
    await http().post('/courier/location').set(as('maksym')).send(KHRESHCHATYK).expect(204);
    const me = await http().get('/courier/me').set(as('maksym')).expect(200);
    expect(me.body).toMatchObject({ isOnline: true, offer: null, activeOrder: null });
    expect(me.body.position.lat).toBeCloseTo(KHRESHCHATYK.lat, 4);
    expect(me.body.position.lng).toBeCloseTo(KHRESHCHATYK.lng, 4);
  });

  it('refuses bad coordinates and positions while offline', async () => {
    await http().post('/courier/location').set(as('maksym')).send({ lat: 200, lng: 30 }).expect(400);
    const offline = await http().post('/courier/location').set(as('maksym')).send(KHRESHCHATYK).expect(409);
    expect(offline.body.code).toBe('COURIER_OFFLINE');
  });

  it('keeps clients out', async () => {
    await http().post('/courier/online').set(as('olena')).expect(403);
  });
});
