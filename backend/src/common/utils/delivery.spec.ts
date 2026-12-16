import { deliveryFee, etaRange, travelMinutes } from './delivery.js';

describe('deliveryFee', () => {
  it('charges only the base fee for the first km', () => {
    expect(deliveryFee(0, 2900, 800)).toBe(2900);
    expect(deliveryFee(1000, 2900, 800)).toBe(2900);
  });

  it('adds per-km fee after the first km and rounds to whole hryvnia', () => {
    expect(deliveryFee(2300, 2900, 800)).toBe(3900);
    expect(deliveryFee(1500, 2900, 850)).toBe(3300);
  });

  it('returns zero for a free-delivery restaurant', () => {
    expect(deliveryFee(4000, 0, 0)).toBe(0);
  });
});

describe('travelMinutes', () => {
  it('uses 1.3 route factor at 25 km/h and rounds up', () => {
    expect(travelMinutes(0)).toBe(0);
    expect(travelMinutes(2300)).toBe(8);
    expect(travelMinutes(5000)).toBe(16);
  });
});

describe('etaRange', () => {
  it('adds prep time and a 10 minute window', () => {
    expect(etaRange(20, 2300)).toEqual({ min: 28, max: 38 });
  });
});
