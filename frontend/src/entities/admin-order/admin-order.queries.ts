import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query';
import { getAdminLive, getAdminOrder, listAdminOrders } from './admin-order.api';
import type { AdminOrdersListParams } from './admin-order.types';

const LIVE_POLL_MS = 10_000;

export const adminOrderKeys = {
  all: ['admin-orders'] as const,
  live: ['admin-orders', 'live'] as const,
  list: (params: Omit<AdminOrdersListParams, 'cursor'>) => ['admin-orders', 'list', params] as const,
  detail: (id: string) => ['admin-orders', 'detail', id] as const,
};

export function adminLiveQuery() {
  return queryOptions({
    queryKey: adminOrderKeys.live,
    queryFn: getAdminLive,
    refetchInterval: LIVE_POLL_MS,
  });
}

export function adminOrdersListQuery(params: Omit<AdminOrdersListParams, 'cursor'>) {
  return infiniteQueryOptions({
    queryKey: adminOrderKeys.list(params),
    queryFn: ({ pageParam }) => listAdminOrders({ ...params, cursor: pageParam }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
}

export function adminOrderQuery(id: string) {
  return queryOptions({
    queryKey: adminOrderKeys.detail(id),
    queryFn: () => getAdminOrder(id),
  });
}
