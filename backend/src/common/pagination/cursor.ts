import { HttpStatus } from '@nestjs/common';
import { AppException } from '@/common/errors/app.exception.js';

export type CursorPage<T> = { items: T[]; nextCursor: string | null };

type CursorPosition = { createdAt: Date; id: string };

export function encodeCursor(row: CursorPosition): string {
  return Buffer.from(JSON.stringify({ c: row.createdAt.toISOString(), i: row.id })).toString('base64url');
}

export function decodeCursor(cursor: string): CursorPosition {
  try {
    const parsed: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (typeof parsed === 'object' && parsed !== null && 'c' in parsed && 'i' in parsed) {
      const { c, i } = parsed;
      const createdAt = typeof c === 'string' ? new Date(c) : null;
      if (createdAt && !Number.isNaN(createdAt.getTime()) && typeof i === 'string' && i.length > 0) {
        return { createdAt, id: i };
      }
    }
  } catch {
    throw invalidCursor();
  }
  throw invalidCursor();
}

export function afterCursor(cursor: string | undefined) {
  if (!cursor) return {};
  const { createdAt, id } = decodeCursor(cursor);
  return { OR: [{ createdAt: { lt: createdAt } }, { createdAt, id: { lt: id } }] };
}

export function toCursorPage<T extends CursorPosition>(rows: T[], limit: number): CursorPage<T> {
  const items = rows.slice(0, limit);
  const hasMore = rows.length > limit;
  return { items, nextCursor: hasMore ? encodeCursor(items[items.length - 1]) : null };
}

function invalidCursor(): AppException {
  return new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, { cursor: ['cursor is invalid'] });
}
