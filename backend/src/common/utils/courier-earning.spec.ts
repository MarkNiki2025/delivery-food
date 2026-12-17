import { courierEarning } from './courier-earning.js';

describe('courierEarning', () => {
  it('pays 40 UAH plus 8 UAH per km, rounded to a whole hryvnia', () => {
    expect(courierEarning(3200)).toBe(6600);
    expect(courierEarning(0)).toBe(4000);
  });
});
