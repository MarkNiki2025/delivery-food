import type { Order } from '@/entities/order/order.types';

export type Point = { lat: number; lng: number };

export type OfferOrder = {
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

export type Offer = { id: string; expiresAt: string; order: OfferOrder };

export type CourierMe = {
  isOnline: boolean;
  position: Point | null;
  offer: Offer | null;
  activeOrder: Order | null;
};
