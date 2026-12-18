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
  | 'RESTAURANT_NOT_ACCEPTING'
  | 'RESTAURANT_CLOSED'
  | 'OUT_OF_DELIVERY_ZONE'
  | 'ITEM_UNAVAILABLE'
  | 'INVALID_OPTIONS'
  | 'IDEMPOTENCY_KEY_REQUIRED'
  | 'PROMO_NOT_FOUND'
  | 'PROMO_NOT_ACTIVE'
  | 'PROMO_MIN_ORDER'
  | 'PROMO_WRONG_RESTAURANT'
  | 'PROMO_ALREADY_USED'
  | 'PROMO_LIMIT_REACHED'
  | 'GEOCODER_UNAVAILABLE'
  | 'PAYMENT_UNAVAILABLE'
  | 'ORDER_NOT_PAYABLE'
  | 'INVALID_TRANSITION'
  | 'ORDER_NOT_CANCELLABLE'
  | 'REFUND_FAILED'
  | 'REFUND_EXCEEDS_PAID'
  | 'COURIER_OFFLINE'
  | 'COURIER_HAS_ACTIVE_ORDER'
  | 'OFFER_NOT_AVAILABLE'
  | 'COURIER_BUSY'
  | 'ORDER_ALREADY_ASSIGNED'
  | 'COMPLAINT_EXISTS'
  | 'COMPLAINT_NOT_ALLOWED'
  | 'COMPLAINT_ALREADY_RESOLVED'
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
  'RESTAURANT_NOT_ACCEPTING',
  'RESTAURANT_CLOSED',
  'OUT_OF_DELIVERY_ZONE',
  'ITEM_UNAVAILABLE',
  'INVALID_OPTIONS',
  'IDEMPOTENCY_KEY_REQUIRED',
  'PROMO_NOT_FOUND',
  'PROMO_NOT_ACTIVE',
  'PROMO_MIN_ORDER',
  'PROMO_WRONG_RESTAURANT',
  'PROMO_ALREADY_USED',
  'PROMO_LIMIT_REACHED',
  'GEOCODER_UNAVAILABLE',
  'PAYMENT_UNAVAILABLE',
  'ORDER_NOT_PAYABLE',
  'INVALID_TRANSITION',
  'ORDER_NOT_CANCELLABLE',
  'REFUND_FAILED',
  'REFUND_EXCEEDS_PAID',
  'COURIER_OFFLINE',
  'COURIER_HAS_ACTIVE_ORDER',
  'OFFER_NOT_AVAILABLE',
  'COURIER_BUSY',
  'ORDER_ALREADY_ASSIGNED',
  'COMPLAINT_EXISTS',
  'COMPLAINT_NOT_ALLOWED',
  'COMPLAINT_ALREADY_RESOLVED',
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
