import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import { DispatchService } from '@/api/dispatch/dispatch.service.js';
import { RedisService } from '@/infra/redis/redis.service.js';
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
    for (const name of ['napoli', 'maksym', 'admin']) {
      const user = await ctx.prisma.user.findUniqueOrThrow({ where: { email: `${name}@quickbite.test` } });
      tokens.set(name, await tokenFor(ctx.app, user));
    }
    const redis = ctx.app.get(RedisService).client;
    const keys = await redis.keys('courier*');
    if (keys.length > 0) await redis.del(...keys);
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

  it('pushes the new status to the order room and admins when the restaurant accepts', async () => {
    const socket = await connect(tokens.get('olena'));
    const joined = await join(socket, orderId);
    if (!joined.ok) throw new Error('join failed');
    await ctx.prisma.order.update({ where: { id: orderId }, data: { status: 'PAID' } });
    const admin = await connect(tokens.get('admin'));
    const updated = new Promise<{ historyId: string; order: { status: string; courierEarning: unknown } }>((resolve) =>
      socket.once('order:updated', resolve),
    );
    const seenByAdmin = new Promise<{ order: { id: string } }>((resolve) => admin.once('order:updated', resolve));
    await request(ctx.app.getHttpServer())
      .post(`/cabinet/orders/${orderId}/accept`)
      .set('Authorization', `Bearer ${tokens.get('napoli')}`)
      .expect(200);
    const event = await updated;
    expect(event.order.status).toBe('PREPARING');
    expect(BigInt(event.historyId)).toBeGreaterThan(BigInt(joined.historyId));
    expect(event.order.courierEarning).toBeNull();
    expect((await seenByAdmin).order.id).toBe(orderId);
  });

  it('signals a courier when dispatch offers them an order', async () => {
    const courier = { Authorization: `Bearer ${tokens.get('maksym')}` };
    const restaurant = await ctx.prisma.restaurant.findUniqueOrThrow({ where: { slug: 'napoli-pizza' } });
    await request(ctx.app.getHttpServer()).post('/courier/online').set(courier).expect(204);
    await request(ctx.app.getHttpServer())
      .post('/courier/location')
      .set(courier)
      .send({ lat: restaurant.lat + 0.003, lng: restaurant.lng })
      .expect(204);
    const socket = await connect(tokens.get('maksym'));
    const changed = new Promise<void>((resolve) => socket.once('courier:changed', () => resolve()));
    await ctx.app.get(DispatchService).sweep();
    await changed;
  });

  it('streams the courier position to the order room and keeps the trail', async () => {
    const maksym = await ctx.prisma.user.findUniqueOrThrow({ where: { email: 'maksym@quickbite.test' } });
    await ctx.prisma.deliveryOffer.updateMany({ where: { status: 'PENDING' }, data: { status: 'EXPIRED' } });
    await ctx.prisma.order.update({ where: { id: orderId }, data: { status: 'PICKED_UP', courierId: maksym.id } });
    await ctx.prisma.courierProfile.update({
      where: { userId: maksym.id },
      data: { isOnline: true, activeOrderId: orderId },
    });
    const redis = ctx.app.get(RedisService).client;
    const throttles = await redis.keys('courier:*:loc-throttle');
    if (throttles.length > 0) await redis.del(...throttles);
    const client = await connect(tokens.get('olena'));
    await join(client, orderId);
    const courier = await connect(tokens.get('maksym'));
    const position = new Promise<{ orderId: string; lat: number; lng: number; etaMinutes: number | null }>((resolve) =>
      client.once('order:courier-location', resolve),
    );

    const ack = await courier.emitWithAck('courier:location', { lat: 50.45, lng: 30.52 });

    expect(ack).toEqual({ ok: true });
    expect(await position).toMatchObject({ orderId, lat: 50.45, lng: 30.52, etaMinutes: expect.any(Number) });
    expect(await courier.emitWithAck('courier:location', { lat: 200, lng: 30 })).toEqual({
      ok: false,
      code: 'VALIDATION_FAILED',
    });
    const track = await request(ctx.app.getHttpServer())
      .get(`/orders/${orderId}/track`)
      .set('Authorization', `Bearer ${tokens.get('olena')}`)
      .expect(200);
    expect(track.body.points).toEqual([{ lat: 50.45, lng: 30.52 }]);
  });
});
