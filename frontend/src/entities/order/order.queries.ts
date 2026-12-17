import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query';
import { getOrder, getOrderPayment, listOrders, quoteOrder } from './order.api';
import type { OrderStatus, QuoteRequest } from './order.types';

export const orderKeys = {
  all: ['orders'] as const,
  list: (status: OrderStatus[]) => [...orderKeys.all, 'list', status] as const,
  quote: (body: QuoteRequest) => [...orderKeys.all, 'quote', body] as const,
  detail: (id: string) => [...orderKeys.all, 'detail', id] as const,
  payment: (id: string) => [...orderKeys.all, 'payment', id] as const,
};

export function quoteQuery(body: QuoteRequest | null) {
  return queryOptions({
    queryKey: body ? orderKeys.quote(body) : [...orderKeys.all, 'quote', null],
    queryFn: () => quoteOrder(body as QuoteRequest),
    enabled: body !== null,
    placeholderData: keepPreviousData,
  });
}

export function orderQuery(id: string) {
  return queryOptions({
    queryKey: orderKeys.detail(id),
    queryFn: () => getOrder(id),
  });
}

export function orderPaymentQuery(id: string) {
  return queryOptions({
    queryKey: orderKeys.payment(id),
    queryFn: () => getOrderPayment(id),
    staleTime: Infinity,
  });
}

export const ACTIVE_STATUSES: OrderStatus[] = ['CREATED', 'PAID', 'ACCEPTED', 'PREPARING', 'READY', 'PICKED_UP'];

export const HISTORY_STATUSES: OrderStatus[] = ['DELIVERED'];

const ACTIVE_LIMIT = 100;

export function activeOrdersQuery() {
  return queryOptions({
    queryKey: orderKeys.list(ACTIVE_STATUSES),
    queryFn: () => listOrders({ status: ACTIVE_STATUSES, limit: ACTIVE_LIMIT }),
    staleTime: 0,
  });
}

export function orderHistoryQuery() {
  return infiniteQueryOptions({
    queryKey: orderKeys.list(HISTORY_STATUSES),
    queryFn: ({ pageParam }) => listOrders({ status: HISTORY_STATUSES, cursor: pageParam }),
    staleTime: 0,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
}
