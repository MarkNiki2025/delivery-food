import 'reflect-metadata';
import { validateEnv } from './env.validation.js';

const BASE = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  PORT: '4000',
  FRONTEND_URL: 'http://localhost:3000',
  JWT_ACCESS_SECRET: 'secret',
  JWT_ACCESS_TTL: '15m',
  REFRESH_TTL_DAYS: '30',
  SEED_PASSWORD: 'secret',
  STRIPE_SECRET_KEY: 'sk_test_123',
  STRIPE_WEBHOOK_SECRET: 'whsec_123',
};

describe('validateEnv', () => {
  it('accepts test-mode stripe keys', () => {
    expect(validateEnv(BASE).STRIPE_SECRET_KEY).toBe('sk_test_123');
  });

  it.each(['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'])('refuses to start without %s', (name) => {
    const { [name]: _missing, ...rest } = BASE as Record<string, string>;
    expect(() => validateEnv(rest)).toThrow(name);
  });

  it('refuses a live stripe key', () => {
    expect(() => validateEnv({ ...BASE, STRIPE_SECRET_KEY: 'sk_live_123' })).toThrow('STRIPE_SECRET_KEY');
  });

  it('runs payment jobs unless they are switched off with the word false', () => {
    expect(validateEnv(BASE).PAYMENT_JOBS_ENABLED).toBe(true);
    expect(validateEnv({ ...BASE, PAYMENT_JOBS_ENABLED: 'true' }).PAYMENT_JOBS_ENABLED).toBe(true);
    expect(validateEnv({ ...BASE, PAYMENT_JOBS_ENABLED: 'false' }).PAYMENT_JOBS_ENABLED).toBe(false);
  });
});
