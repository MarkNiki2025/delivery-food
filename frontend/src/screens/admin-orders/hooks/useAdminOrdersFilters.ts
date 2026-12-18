'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import type { OrderStatus } from '@/entities/order/order.types';
import { usePathname, useRouter } from '@/i18n/navigation';
import type { AdminOrdersFilterState } from '../admin-orders.types';

const ALL_STATUSES: OrderStatus[] = [
  'CREATED',
  'PAID',
  'ACCEPTED',
  'PREPARING',
  'READY',
  'PICKED_UP',
  'DELIVERED',
  'CANCELLED',
  'REJECTED',
];
const DAY = /^\d{4}-\d{2}-\d{2}$/;


function isOrderStatus(value: string): value is OrderStatus {
  return (ALL_STATUSES as readonly string[]).includes(value);
}

function parseFilters(params: URLSearchParams): AdminOrdersFilterState {
  const status = params.get('status');
  const from = params.get('from');
  const to = params.get('to');
  return {
    status: status ? status.split(',').filter(isOrderStatus) : [],
    q: params.get('q')?.slice(0, 100) ?? '',
    from: from && DAY.test(from) ? from : null,
    to: to && DAY.test(to) ? to : null,
  };
}

function toQuery(filters: AdminOrdersFilterState): Record<string, string> {
  const query: Record<string, string> = {};
  if (filters.status.length > 0) query.status = filters.status.join(',');
  if (filters.q) query.q = filters.q;
  if (filters.from) query.from = filters.from;
  if (filters.to) query.to = filters.to;
  return query;
}

export function useAdminOrdersFilters() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  const filters = useMemo(() => parseFilters(new URLSearchParams(searchParams.toString())), [searchParams]);

  const setFilters = useCallback(
    (patch: Partial<AdminOrdersFilterState>) => {
      const href = { pathname, query: toQuery({ ...filters, ...patch }) };
      const typing = Object.keys(patch).every((key) => key === 'q');
      if (typing) router.replace(href, { scroll: false });
      else router.push(href, { scroll: false });
    },
    [router, pathname, filters],
  );

  const resetFilters = useCallback(() => {
    router.push(pathname, { scroll: false });
  }, [router, pathname]);

  const isFiltered = Object.keys(toQuery(filters)).length > 0;

  return { filters, setFilters, resetFilters, isFiltered, allStatuses: ALL_STATUSES };
}
