export const CUISINES = ['PIZZA', 'SUSHI', 'BURGERS', 'HEALTHY', 'DESSERTS', 'ASIAN', 'ITALIAN', 'MEXICAN'] as const;

export type Cuisine = (typeof CUISINES)[number];

export type RestaurantsSort = 'distance' | 'rating';

export type RestaurantCard = {
  id: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  cuisine: Cuisine;
  ratingAvg: number;
  ratingCount: number;
  isOpen: boolean;
  isAcceptingOrders: boolean;
  distanceM: number | null;
  deliveryFee: number | null;
  eta: { min: number; max: number } | null;
};

export type CursorPage<T> = { items: T[]; nextCursor: string | null };

export type RestaurantsParams = {
  lat?: number;
  lng?: number;
  q?: string;
  cuisine?: Cuisine;
  openNow?: boolean;
  maxEta?: number;
  sort?: RestaurantsSort;
  limit?: number;
};
