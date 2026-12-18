import { isDelayed, isNoCourier } from './order-flags.js';

const NOW = new Date('2026-12-18T12:00:00Z');
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);

describe('isNoCourier', () => {
  it('flags an order searching for a courier for more than 5 minutes', () => {
    expect(isNoCourier({ courierId: null, dispatchStartedAt: minutesAgo(5) }, NOW)).toBe(false);
    expect(isNoCourier({ courierId: null, dispatchStartedAt: minutesAgo(5.1) }, NOW)).toBe(true);
  });

  it('ignores orders with a courier or not yet dispatched', () => {
    expect(isNoCourier({ courierId: 'c1', dispatchStartedAt: minutesAgo(30) }, NOW)).toBe(false);
    expect(isNoCourier({ courierId: null, dispatchStartedAt: null }, NOW)).toBe(false);
  });
});

describe('isDelayed', () => {
  const order = { paidAt: minutesAgo(0), avgPrepMinutes: 20, distanceM: 2000 };

  it('flags an order once the latest ETA the client saw has passed', () => {
    expect(isDelayed({ ...order, paidAt: minutesAgo(37) }, NOW)).toBe(false);
    expect(isDelayed({ ...order, paidAt: minutesAgo(37.1) }, NOW)).toBe(true);
  });

  it('never flags an unpaid order', () => {
    expect(isDelayed({ ...order, paidAt: null }, NOW)).toBe(false);
  });
});
