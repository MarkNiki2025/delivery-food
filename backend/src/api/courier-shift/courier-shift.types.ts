export type Point = { lat: number; lng: number };

export type CourierMeView = {
  isOnline: boolean;
  position: Point | null;
  offer: null;
  activeOrder: null;
};

export type NearbyCourier = { courierId: string; distanceM: number };
