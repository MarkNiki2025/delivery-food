import type { Cuisine, RestaurantsSort } from '@/entities/restaurant/restaurant.types';

export type CatalogFilters = {
  q: string;
  cuisine: Cuisine | null;
  openNow: boolean;
  maxEta: number | null;
  sort: RestaurantsSort;
};
