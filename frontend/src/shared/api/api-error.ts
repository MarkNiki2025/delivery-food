import { isAxiosError } from 'axios';

export type ErrorCode =
  | 'VALIDATION_FAILED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'EMAIL_TAKEN'
  | 'INVALID_CREDENTIALS'
  | 'INVALID_REFRESH_TOKEN'
  | 'RATE_LIMITED'
  | 'INTERNAL'
  | 'NETWORK';

export type ApiError = { code: ErrorCode; status: number; details?: unknown };

const KNOWN_CODES = new Set<string>([
  'VALIDATION_FAILED',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'NOT_FOUND',
  'EMAIL_TAKEN',
  'INVALID_CREDENTIALS',
  'INVALID_REFRESH_TOKEN',
  'RATE_LIMITED',
  'INTERNAL',
  'NETWORK',
]);

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string' && KNOWN_CODES.has(value);
}

export function toApiError(error: unknown): ApiError {
  if (!isAxiosError(error)) return { code: 'INTERNAL', status: 0 };
  if (!error.response) return { code: 'NETWORK', status: 0 };
  const data: unknown = error.response.data;
  const body = typeof data === 'object' && data !== null ? (data as { code?: unknown; details?: unknown }) : {};
  return {
    code: isErrorCode(body.code) ? body.code : 'INTERNAL',
    status: error.response.status,
    details: body.details,
  };
}
