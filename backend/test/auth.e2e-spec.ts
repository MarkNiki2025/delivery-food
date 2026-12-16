import request from 'supertest';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

describe('auth', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  const http = () => request(ctx.app.getHttpServer());
  const register = (email: string) =>
    http().post('/auth/register').send({ email, password: 'Secret123!', name: 'Test' }).expect(201);
  const cookieOf = (res: request.Response) => res.headers['set-cookie'] as unknown as string[];

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await resetDb(ctx.prisma);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('registers a client and sets refresh cookie', async () => {
    const res = await http()
      .post('/auth/register')
      .send({ email: 'new@test.dev', password: 'Secret123!', name: 'Новий' })
      .expect(201);
    expect(res.body.user.role).toBe('CLIENT');
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(cookieOf(res)[0]).toMatch(/qb_refresh=.*HttpOnly/);
  });

  it('stores only a hash of the refresh token', async () => {
    const res = await register('hash@test.dev');
    const raw = /qb_refresh=([^;]+)/.exec(cookieOf(res)[0])![1];
    const stored = await ctx.prisma.refreshToken.findFirstOrThrow();
    expect(stored.tokenHash).not.toBe(decodeURIComponent(raw));
  });

  it('rejects role in register body', async () => {
    const res = await http()
      .post('/auth/register')
      .send({ email: 'x@test.dev', password: 'Secret123!', name: 'X', role: 'ADMIN' })
      .expect(400);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(await ctx.prisma.user.count({ where: { email: 'x@test.dev' } })).toBe(0);
  });

  it('returns field details for invalid body', async () => {
    const res = await http()
      .post('/auth/register')
      .send({ email: 'not-an-email', password: 'short', name: 'X' })
      .expect(400);
    expect(Object.keys(res.body.details).sort()).toEqual(['email', 'name', 'password']);
  });

  it('rejects duplicate email', async () => {
    await register('dup@test.dev');
    const res = await http()
      .post('/auth/register')
      .send({ email: 'DUP@test.dev', password: 'Secret123!', name: 'Dup' })
      .expect(409);
    expect(res.body.code).toBe('EMAIL_TAKEN');
  });

  it('logs in with normalized email', async () => {
    await register('olena2@test.dev');
    await http().post('/auth/login').send({ email: '  Olena2@Test.dev ', password: 'Secret123!' }).expect(200);
  });

  it('same error for wrong email and wrong password', async () => {
    await register('a@test.dev');
    const r1 = await http().post('/auth/login').send({ email: 'none@test.dev', password: 'Secret123!' }).expect(401);
    const r2 = await http().post('/auth/login').send({ email: 'a@test.dev', password: 'Wrong123!' }).expect(401);
    expect(r1.body.code).toBe('INVALID_CREDENTIALS');
    expect(r2.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('rotates refresh token', async () => {
    const cookie = cookieOf(await register('r@test.dev'));
    const first = await http().post('/auth/refresh').set('Cookie', cookie).expect(200);
    expect(first.body.accessToken).toEqual(expect.any(String));
    const reused = await http().post('/auth/refresh').set('Cookie', cookie).expect(401);
    expect(reused.body.code).toBe('INVALID_REFRESH_TOKEN');
    await http().post('/auth/refresh').set('Cookie', cookieOf(first)).expect(200);
  });

  it('refresh without cookie is rejected', async () => {
    const res = await http().post('/auth/refresh').expect(401);
    expect(res.body.code).toBe('INVALID_REFRESH_TOKEN');
  });

  it('only one of two concurrent refreshes succeeds', async () => {
    const cookie = cookieOf(await register('c@test.dev'));
    const results = await Promise.all([
      http().post('/auth/refresh').set('Cookie', cookie),
      http().post('/auth/refresh').set('Cookie', cookie),
    ]);
    expect(results.map((r) => r.status).sort((a, b) => a - b)).toEqual([200, 401]);
    expect(await ctx.prisma.refreshToken.count()).toBe(1);
  });

  it('refresh fails after logout', async () => {
    const res = await register('l@test.dev');
    const cookie = cookieOf(res);
    await http()
      .post('/auth/logout')
      .set('Cookie', cookie)
      .set('Authorization', `Bearer ${res.body.accessToken}`)
      .expect(204);
    await http().post('/auth/refresh').set('Cookie', cookie).expect(401);
  });

  it('me requires token', async () => {
    const res = await register('m@test.dev');
    const anonymous = await http().get('/auth/me').expect(401);
    expect(anonymous.body.code).toBe('UNAUTHORIZED');
    const me = await http().get('/auth/me').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
    expect(me.body.email).toBe('m@test.dev');
    expect(me.body.passwordHash).toBeUndefined();
  });
});
