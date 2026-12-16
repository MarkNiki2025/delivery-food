import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { getRestaurant, getRestaurants } from './restaurant.api';
import type { GeoPoint, RestaurantsParams } from './restaurant.types';

export const restaurantKeys = {
  all: ['restaurants'] as const,
  list: (params: RestaurantsParams) => [...restaurantKeys.all, 'list', params] as const,
  detail: (slug: string, point: GeoPoint) => [...restaurantKeys.all, 'detail', slug, point] as const,
};

export function restaurantsInfiniteQuery(params: RestaurantsParams) {
  return infiniteQueryOptions({
    queryKey: restaurantKeys.list(params),
    queryFn: ({ pageParam }) => getRestaurants({ ...params, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
}

export function restaurantQuery(slug: string, point: GeoPoint) {
  return queryOptions({
    queryKey: restaurantKeys.detail(slug, point),
    queryFn: () => getRestaurant(slug, point),
  });
}
