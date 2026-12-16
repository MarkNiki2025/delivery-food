import type { Cuisine } from '@/generated/prisma/client.js';
import type { HoursRow } from './opening-hours.js';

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

export type MenuOptionView = { id: string; name: string; priceDelta: number };

export type OptionGroupView = {
  id: string;
  name: string;
  isRequired: boolean;
  minSelect: number;
  maxSelect: number;
  options: MenuOptionView[];
};

export type MenuItemView = {
  id: string;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  isAvailable: boolean;
  optionGroups: OptionGroupView[];
};

export type MenuCategoryView = { id: string; name: string; items: MenuItemView[] };

export type RestaurantDetails = RestaurantCard & {
  description: string | null;
  addressText: string;
  lat: number;
  lng: number;
  deliveryRadiusM: number;
  closesAt: string | null;
  openingHours: HoursRow[];
  categories: MenuCategoryView[];
};
