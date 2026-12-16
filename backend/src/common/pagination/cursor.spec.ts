import { AppException } from '@/common/errors/app.exception.js';
import { decodeCursor, encodeCursor, toCursorPage } from './cursor.js';

describe('cursor', () => {
  const row = { createdAt: new Date('2026-12-15T10:00:00.123Z'), id: '6f1c2c2e-1d2a-4f7e-9a51-0c3e4d5f6a7b' };

  it('round-trips a row position', () => {
    expect(decodeCursor(encodeCursor(row))).toEqual(row);
  });

  it.each(['garbage', '', encodeURIComponent('{"c":1}'), Buffer.from('{"c":"nope","i":"x"}').toString('base64url')])(
    'rejects invalid cursor %j',
    (cursor) => {
      try {
        decodeCursor(cursor);
        expect.unreachable();
      } catch (error) {
        expect(error).toBeInstanceOf(AppException);
        expect((error as AppException).code).toBe('VALIDATION_FAILED');
      }
    },
  );

  it('builds next cursor only when there are more rows', () => {
    const rows = [row, { ...row, id: 'b' }, { ...row, id: 'a' }];
    const full = toCursorPage(rows, 2);
    expect(full.items).toHaveLength(2);
    expect(decodeCursor(full.nextCursor!)).toEqual({ createdAt: row.createdAt, id: 'b' });
    expect(toCursorPage(rows, 3).nextCursor).toBeNull();
  });
});
