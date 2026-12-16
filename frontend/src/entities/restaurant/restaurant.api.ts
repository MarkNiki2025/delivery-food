import { api } from '@/shared/api/api';
import type { CursorPage, RestaurantCard, RestaurantsParams } from './restaurant.types';

export async function getRestaurants(params: RestaurantsParams & { cursor?: string }): Promise<CursorPage<RestaurantCard>> {
  const { data } = await api.get<CursorPage<RestaurantCard>>('/restaurants', { params });
  return data;
}
