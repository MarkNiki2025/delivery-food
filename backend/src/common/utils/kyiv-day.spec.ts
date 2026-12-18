import { kyivDayStart } from './kyiv-day.js';

describe('kyivDayStart', () => {
  it('returns Kyiv midnight in winter and summer time', () => {
    expect(kyivDayStart('2026-12-18').toISOString()).toBe('2026-12-17T22:00:00.000Z');
    expect(kyivDayStart('2026-07-01').toISOString()).toBe('2026-06-30T21:00:00.000Z');
  });
});
