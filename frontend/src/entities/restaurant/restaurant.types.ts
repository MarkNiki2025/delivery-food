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

export type GeoPoint = { lat: number; lng: number };

export type MenuOption = { id: string; name: string; priceDelta: number };

export type OptionGroup = {
  id: string;
  name: string;
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
  options: MenuOption[];
};

export type MenuItem = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  isAvailable: boolean;
  optionGroups: OptionGroup[];
};

export type MenuCategory = { id: string; name: string; items: MenuItem[] };

export type OpeningHoursRow = { weekday: number; opensAtMin: number; closesAtMin: number };

export type RestaurantDetails = RestaurantCard & {
  description: string | null;
  addressText: string;
  lat: number;
  lng: number;
  deliveryRadiusM: number;
  closesAt: string | null;
  openingHours: OpeningHoursRow[];
  categories: MenuCategory[];
};
