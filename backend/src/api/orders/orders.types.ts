import type { OrderStatus } from '@/generated/prisma/client.js';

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
  displayCurrency: string;
  fxRate: number | null;
  acceptDeadline: Date | null;
  historyId: string;
  courier: { name: string; lat: number | null; lng: number | null; etaMinutes: number | null } | null;
  courierEarning: number | null;
  items: OrderItemView[];
  createdAt: Date;
};

export type OrderListItemView = {
  id: string;
  number: number;
  status: OrderStatus;
  restaurant: { name: string; slug: string; imageUrl: string | null };
  itemsCount: number;
  total: number;
  refundedTotal: number;
  displayCurrency: string;
  fxRate: number | null;
  acceptDeadline: Date | null;
  createdAt: Date;
};

export type PlacedOrderView = OrderView & { payment: { clientSecret: string } | null };
