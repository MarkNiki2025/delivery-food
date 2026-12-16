import { HttpStatus } from '@nestjs/common';
import { AppException } from '@/common/errors/app.exception.js';
import type { CatalogSort } from './restaurants.types.js';

export type CatalogCursor = { sort: CatalogSort; key: number; id: string; lat?: number; lng?: number };

type CursorScope = { sort: CatalogSort; lat?: number; lng?: number };

type EncodedCursor = { s: CatalogSort; k: number; i: string; la?: number; lo?: number };

export function encodeCatalogCursor(cursor: CatalogCursor): string {
  const encoded: EncodedCursor = { s: cursor.sort, k: cursor.key, i: cursor.id, la: cursor.lat, lo: cursor.lng };
  return Buffer.from(JSON.stringify(encoded)).toString('base64url');
}

export function decodeCatalogCursor(raw: string, expected: CursorScope): CatalogCursor {
  const cursor = parse(raw);
  if (cursor.sort !== expected.sort || cursor.lat !== expected.lat || cursor.lng !== expected.lng) {
    throw invalidCursor();
  }
  return cursor;
}

function parse(raw: string): CatalogCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    throw invalidCursor();
  }
  if (typeof parsed !== 'object' || parsed === null) throw invalidCursor();
  const { s, k, i, la, lo } = parsed as Partial<Record<keyof EncodedCursor, unknown>>;
  const validSort = s === 'distance' || s === 'rating';
  const validCoordinate = (value: unknown) => value === undefined || (typeof value === 'number' && Number.isFinite(value));
  if (!validSort || typeof k !== 'number' || !Number.isFinite(k) || typeof i !== 'string' || i.length === 0) {
    throw invalidCursor();
  }
  if (!validCoordinate(la) || !validCoordinate(lo)) throw invalidCursor();
  return {
    sort: s,
    key: k,
    id: i,
    ...(la === undefined ? {} : { lat: la as number }),
    ...(lo === undefined ? {} : { lng: lo as number }),
  };
}

function invalidCursor(): AppException {
  return new AppException('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, { cursor: ['cursor is invalid'] });
}
