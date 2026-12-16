import { queryOptions } from '@tanstack/react-query';
import { api } from '@/shared/api/api';
import type { DeliveryAddress } from './delivery-address.types';

export const MIN_QUERY_LENGTH = 3;

type GeoNear = { lat: number; lng: number };

export async function searchAddresses(q: string, near: GeoNear): Promise<DeliveryAddress[]> {
  const { data } = await api.get<{ items: DeliveryAddress[] }>('/geo/search', { params: { q, ...near } });
  return data.items;
}

export function addressSearchQuery(q: string, near: GeoNear) {
  return queryOptions({
    queryKey: ['geo', 'search', q, near] as const,
    queryFn: () => searchAddresses(q, near),
    enabled: q.length >= MIN_QUERY_LENGTH,
    staleTime: 5 * 60_000,
  });
}
