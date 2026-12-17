import { infiniteQueryOptions, keepPreviousData, queryOptions } from '@tanstack/react-query';
import { getOrder, getOrderPayment, listOrders, quoteOrder } from './order.api';
import type { QuoteRequest } from './order.types';

export const orderKeys = {
  all: ['orders'] as const,
  list: () => [...orderKeys.all, 'list'] as const,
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

export function ordersInfiniteQuery() {
  return infiniteQueryOptions({
    queryKey: orderKeys.list(),
    queryFn: ({ pageParam }) => listOrders(pageParam),
    staleTime: 0,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });
}
