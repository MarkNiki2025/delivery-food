import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import { seed } from '../prisma/seed.js';
import { createClientTokens, tokenFor } from './utils/auth-as.js';
import { createTestApp } from './utils/create-test-app.js';
import { resetDb } from './utils/reset-db.js';

type JoinAck = { ok: true; historyId: string; order: { id: string; status: string } } | { ok: false; code: string };

describe('realtime', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let url: string;
  const tokens = new Map<string, string>();
  const sockets: Socket[] = [];
  let orderId: string;

  const connect = (token?: string) =>
    new Promise<Socket>((resolve, reject) => {
      const socket = io(url, { auth: token ? { token } : {}, transports: ['websocket'], reconnection: false });
      sockets.push(socket);
      socket.once('connect', () => resolve(socket));
      socket.once('connect_error', reject);
    });

  const join = (socket: Socket, id: string) => socket.emitWithAck('order:join', { orderId: id }) as Promise<JoinAck>;

  beforeAll(async () => {
    ctx = await createTestApp();
    await ctx.app.listen(0);
    url = `http://127.0.0.1:${(ctx.app.getHttpServer().address() as AddressInfo).port}`;
    await resetDb(ctx.prisma);
    await seed(ctx.prisma);
    const olena = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'olena@quickbite.test' } });
    tokens.set('olena', await tokenFor(ctx.app, olena));
    const [other] = await createClientTokens(ctx.app, ctx.prisma, 1);
    tokens.set('other', other);
    const restaurant = await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } });
    const cola = await ctx.prisma.menuItem.findFirstOrThrow({ where: { name: 'Cola 0.5' } });
    const res = await request(ctx.app.getHttpServer())
      .post('/orders')
      .set('Authorization', `Bearer ${tokens.get('olena')}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        restaurantId: restaurant.id,
        location: { lat: 50.4474, lng: 30.5223 },
        addressText: 'Хрещатик, 22',
        items: [{ menuItemId: cola.id, quantity: 6, optionIds: [] }],
      })
      .expect(201);
    orderId = res.body.id;
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.disconnect();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('refuses a connection without a valid token', async () => {
    await expect(connect()).rejects.toThrow('UNAUTHORIZED');
    await expect(connect('not-a-jwt')).rejects.toThrow('UNAUTHORIZED');
  });

  it('lets the client join its order room and returns a snapshot', async () => {
    const ack = await join(await connect(tokens.get('olena')), orderId);
    expect(ack).toMatchObject({ ok: true, order: { id: orderId, status: 'CREATED' } });
    if (ack.ok) expect(BigInt(ack.historyId)).toBeGreaterThan(0n);
  });

  it('hides a foreign order', async () => {
    expect(await join(await connect(tokens.get('other')), orderId)).toEqual({ ok: false, code: 'NOT_FOUND' });
  });
});
