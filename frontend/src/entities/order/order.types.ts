import type { GeoPoint } from '@/entities/restaurant/restaurant.types';

export type OrderStatus =
  | 'CREATED'
  | 'PAID'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'READY'
  | 'PICKED_UP'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REJECTED';

export type PromoErrorCode =
  | 'PROMO_NOT_FOUND'
  | 'PROMO_NOT_ACTIVE'
  | 'PROMO_MIN_ORDER'
  | 'PROMO_WRONG_RESTAURANT'
  | 'PROMO_ALREADY_USED'
  | 'PROMO_LIMIT_REACHED';

export type OrderLineInput = { menuItemId: string; quantity: number; optionIds: string[] };

export type QuoteRequest = {
  restaurantId: string;
  location: GeoPoint;
  items: OrderLineInput[];
  promoCode?: string;
};

export type CreateOrderRequest = QuoteRequest & {
  addressText: string;
  addressApartment?: string;
  addressComment?: string;
  displayCurrency?: string;
};

export type PricedLine = {
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  options: { id: string; name: string; priceDelta: number }[];
  lineTotal: number;
};

export type QuotePromo =
  | { code: string; applied: true; discount: number }
  | { code: string; applied: false; error: PromoErrorCode };

export type Quote = {
  restaurantId: string;
  lines: PricedLine[];
  subtotal: number;
  distanceM: number;
  deliveryFee: number;
  discount: number;
  total: number;
  etaMinutes: number;
  promo: QuotePromo | null;
};

export type OrderItem = {
  name: string;
  unitPrice: number;
  quantity: number;
  options: { name: string; priceDelta: number }[];
  lineTotal: number;
};

export type Order = {
  id: string;
  number: number;
  status: OrderStatus;
  historyId: string;
  restaurantId: string;
  restaurant: { name: string; lat: number; lng: number };
  addressText: string;
  addressApartment: string | null;
  addressComment: string | null;
  lat: number;
  lng: number;
  distanceM: number;
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  refundedTotal: number;
  courier: { name: string; lat: number | null; lng: number | null; etaMinutes: number | null } | null;
  courierEarning: number | null;
  displayCurrency: string;
  fxRate: number | null;
  acceptDeadline: string | null;
  items: OrderItem[];
  createdAt: string;
};

export type OrderPayment = { clientSecret: string };

export type OrderListItem = {
  id: string;
  number: number;
  status: OrderStatus;
  restaurant: { name: string; slug: string; imageUrl: string | null };
  itemsCount: number;
  total: number;
  refundedTotal: number;
  displayCurrency: string;
  fxRate: number | null;
  acceptDeadline?: string | null;
  createdAt: string;
};

export type OrderListParams = { status: OrderStatus[]; cursor?: string; limit?: number };

export type OrderListPage = { items: OrderListItem[]; nextCursor: string | null };
