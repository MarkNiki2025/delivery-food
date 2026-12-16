import request from 'supertest';
import type { MockInstance } from 'vitest';
import { RedisService } from '@/infra/redis/redis.service.js';
import { createTestApp } from './utils/create-test-app.js';

const PHOTON_HIT = {
  features: [
    {
      geometry: { type: 'Point', coordinates: [30.5230925, 50.4498465] },
      properties: { street: 'вулиця Хрещатик', housenumber: '22', city: 'Київ' },
    },
  ],
};

describe('geo', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let fetchSpy: MockInstance<typeof fetch>;
  const http = () => request(ctx.app.getHttpServer());

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await ctx.app.get(RedisService).client.flushdb();
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.resolve(Response.json(PHOTON_HIT)));
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('searches addresses without login and caches them in Redis', async () => {
    const res = await http().get('/geo/search').query({ q: 'Хрещатик 22' }).expect(200);
    expect(res.body).toEqual({ items: [{ label: 'вулиця Хрещатик 22, Київ', lat: 50.4498465, lng: 30.5230925 }] });
    await http().get('/geo/search').query({ q: 'хрещатик 22' }).expect(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const keys = await ctx.app.get(RedisService).client.keys('geo:search:*');
    expect(keys).toHaveLength(1);
    expect(await ctx.app.get(RedisService).client.ttl(keys[0])).toBeGreaterThan(23 * 60 * 60);
  });

  it('reverse geocodes a point', async () => {
    const res = await http().get('/geo/reverse').query({ lat: 50.4474, lng: 30.5223 }).expect(200);
    expect(res.body.items[0].label).toBe('вулиця Хрещатик 22, Київ');
  });

  it('validates the query', async () => {
    await http().get('/geo/search').query({ q: 'ab' }).expect(400);
    await http().get('/geo/search').query({ q: 'Хрещатик', lat: 50.45 }).expect(400);
    await http().get('/geo/reverse').query({ lat: 91, lng: 30 }).expect(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('answers 503 when Photon is down', async () => {
    fetchSpy.mockImplementation(() => Promise.resolve(new Response('down', { status: 502 })));
    const res = await http().get('/geo/search').query({ q: 'Хрещатик 22' }).expect(503);
    expect(res.body.code).toBe('GEOCODER_UNAVAILABLE');
  });

  it('limits a client to 30 geocoding requests a minute', async () => {
    for (let index = 0; index < 30; index++) {
      await http().get('/geo/search').query({ q: `Хрещатик ${index}` }).expect(200);
    }
    const res = await http().get('/geo/search').query({ q: 'Хрещатик 31' }).expect(429);
    expect(res.body.code).toBe('RATE_LIMITED');
  });
});
