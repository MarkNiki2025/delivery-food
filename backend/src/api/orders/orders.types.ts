import type { OrderStatus } from '@/generated/prisma/client.js';
import type { PromoError } from '@/api/promo-codes/promo-rules.js';

export type CartLineInput = { menuItemId: string; quantity: number; optionIds: string[] };

export type PricedOption = { id: string; name: string; priceDelta: number };

export type PricedLine = {
  menuItemId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  options: PricedOption[];
  lineTotal: number;
};

export type QuotePromo =
  | { code: string; applied: true; discount: number }
  | { code: string; applied: false; error: PromoError };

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

export type OrderItemView = {
  name: string;
  unitPrice: number;
  quantity: number;
  options: { name: string; priceDelta: number }[];
  lineTotal: number;
};

export type OrderView = {
  id: string;
  number: number;
  status: OrderStatus;
  restaurantId: string;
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
  items: OrderItemView[];
  createdAt: Date;
};
