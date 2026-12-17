import request from 'supertest';
import type { MockInstance } from 'vitest';
import { RedisService } from '@/infra/redis/redis.service.js';
import { createTestApp } from './utils/create-test-app.js';

const NBU_DAY = [
  { exchangedate: '17.12.2026', cc: 'EUR', rate_per_unit: 48.5583 },
  { exchangedate: '17.12.2026', cc: 'USD', rate_per_unit: 45.3275 },
  { exchangedate: '17.12.2026', cc: 'PLN', rate_per_unit: 10.8696 },
  { exchangedate: '17.12.2026', cc: 'GBP', rate_per_unit: 57.1 },
];

const RATES = { PLN: 10.8696, EUR: 48.5583, USD: 45.3275 };

describe('fx', () => {
  let ctx: Awaited<ReturnType<typeof createTestApp>>;
  let fetchSpy: MockInstance<typeof fetch>;
  const http = () => request(ctx.app.getHttpServer());

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  beforeEach(async () => {
    await ctx.app.get(RedisService).client.flushdb();
    fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.resolve(Response.json(NBU_DAY)));
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('returns NBU rates without login and asks NBU only once an hour', async () => {
    const res = await http().get('/fx/rates').expect(200);
    expect(res.body).toEqual({ base: 'UAH', date: '2026-12-17', rates: RATES, updatedAt: expect.any(String) });
    await http().get('/fx/rates').expect(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(await ctx.app.get(RedisService).client.ttl('fx:rates')).toBeGreaterThan(59 * 60);
  });

  it('falls back to the last known rates when NBU is down', async () => {
    await http().get('/fx/rates').expect(200);
    await ctx.app.get(RedisService).client.del('fx:rates');
    fetchSpy.mockImplementation(() => Promise.reject(new Error('down')));
    const res = await http().get('/fx/rates').expect(200);
    expect(res.body.rates).toEqual(RATES);
  });

  it('answers 503 FX_UNAVAILABLE when NBU is down and nothing is cached', async () => {
    fetchSpy.mockImplementation(() => Promise.resolve(new Response('oops', { status: 500 })));
    const res = await http().get('/fx/rates').expect(503);
    expect(res.body.code).toBe('FX_UNAVAILABLE');
  });
});
