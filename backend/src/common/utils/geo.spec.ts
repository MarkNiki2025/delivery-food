import { haversineMeters } from './geo.js';

describe('haversineMeters', () => {
  const khreshchatyk = { lat: 50.4474, lng: 30.5223 };
  const olimpiiska = { lat: 50.432, lng: 30.5165 };

  it('is zero for the same point', () => {
    expect(haversineMeters(khreshchatyk, khreshchatyk)).toBe(0);
  });

  it('matches the Khreshchatyk to Olimpiiska distance within 1%', () => {
    const distance = haversineMeters(khreshchatyk, olimpiiska);
    expect(distance).toBeGreaterThan(1_740);
    expect(distance).toBeLessThan(1_780);
  });

  it('is symmetric', () => {
    expect(haversineMeters(khreshchatyk, olimpiiska)).toBe(haversineMeters(olimpiiska, khreshchatyk));
  });

  it('returns whole meters', () => {
    expect(Number.isInteger(haversineMeters(khreshchatyk, olimpiiska))).toBe(true);
  });
});
