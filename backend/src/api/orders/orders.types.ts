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
