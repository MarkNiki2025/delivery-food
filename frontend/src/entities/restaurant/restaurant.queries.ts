import { infiniteQueryOptions } from '@tanstack/react-query';
import { getRestaurants } from './restaurant.api';
import type { RestaurantsParams } from './restaurant.types';

export const restaurantKeys = {
  all: ['restaurants'] as const,
  list: (params: RestaurantsParams) => [...restaurantKeys.all, 'list', params] as const,
};

export function restaurantsInfiniteQuery(params: RestaurantsParams) {
  return infiniteQueryOptions({
    queryKey: restaurantKeys.list(params),
    queryFn: ({ pageParam }) => getRestaurants({ ...params, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
}
