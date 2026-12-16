import { api } from '@/shared/api/api';
import type { CursorPage, GeoPoint, RestaurantCard, RestaurantDetails, RestaurantsParams } from './restaurant.types';

export async function getRestaurants(params: RestaurantsParams & { cursor?: string }): Promise<CursorPage<RestaurantCard>> {
  const { data } = await api.get<CursorPage<RestaurantCard>>('/restaurants', { params });
  return data;
}

export async function getRestaurant(slug: string, point: GeoPoint): Promise<RestaurantDetails> {
  const { data } = await api.get<RestaurantDetails>(`/restaurants/${encodeURIComponent(slug)}`, { params: point });
  return data;
}
