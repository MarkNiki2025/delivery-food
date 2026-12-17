import type { Point } from '@/api/courier-shift/courier-shift.types.js';
import type { OrderView } from '@/api/orders/orders.types.js';

export type OfferOrderView = {
  id: string;
  number: number;
  restaurant: { name: string; addressText: string; lat: number; lng: number };
  addressText: string;
  lat: number;
  lng: number;
  distanceM: number;
  pickupDistanceM: number | null;
  courierEarning: number | null;
};

export type CourierMeView = {
  isOnline: boolean;
  position: Point | null;
  offer: { id: string; expiresAt: Date; order: OfferOrderView } | null;
  activeOrder: OrderView | null;
};
