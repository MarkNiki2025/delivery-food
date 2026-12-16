import { AppException } from '@/common/errors/app.exception.js';
import { decodeRestaurantsCursor, encodeRestaurantsCursor } from './restaurants-cursor.js';

const ID = '6f1c2c2e-1d2a-4f7e-9a51-0c3e4d5f6a7b';

function expectInvalid(run: () => unknown) {
  try {
    run();
    expect.unreachable();
  } catch (error) {
    expect(error).toBeInstanceOf(AppException);
    expect((error as AppException).code).toBe('VALIDATION_FAILED');
  }
}

describe('restaurants cursor', () => {
  it('round-trips a distance cursor bound to a point', () => {
    const cursor = { sort: 'distance' as const, key: 1234, id: ID, lat: 50.4474, lng: 30.5223 };
    expect(decodeRestaurantsCursor(encodeRestaurantsCursor(cursor), { sort: 'distance', lat: 50.4474, lng: 30.5223 })).toEqual(
      cursor,
    );
  });

  it('round-trips a rating cursor without a point', () => {
    const cursor = { sort: 'rating' as const, key: 4.8, id: ID };
    expect(decodeRestaurantsCursor(encodeRestaurantsCursor(cursor), { sort: 'rating' })).toEqual(cursor);
  });

  it('rejects a cursor made for another sort', () => {
    const raw = encodeRestaurantsCursor({ sort: 'rating', key: 4.8, id: ID });
    expectInvalid(() => decodeRestaurantsCursor(raw, { sort: 'distance', lat: 50.4474, lng: 30.5223 }));
  });

  it('rejects a distance cursor reused with another address', () => {
    const raw = encodeRestaurantsCursor({ sort: 'distance', key: 1234, id: ID, lat: 50.4474, lng: 30.5223 });
    expectInvalid(() => decodeRestaurantsCursor(raw, { sort: 'distance', lat: 50.5, lng: 30.5223 }));
  });

  it('rejects a rating cursor reused after an address appeared', () => {
    const raw = encodeRestaurantsCursor({ sort: 'rating', key: 4.8, id: ID });
    expectInvalid(() => decodeRestaurantsCursor(raw, { sort: 'rating', lat: 50.4474, lng: 30.5223 }));
  });

  it.each(['garbage', '', Buffer.from('{"s":"distance","k":"x","i":""}').toString('base64url')])(
    'rejects malformed cursor %j',
    (raw) => {
      expectInvalid(() => decodeRestaurantsCursor(raw, { sort: 'rating' }));
    },
  );
});
