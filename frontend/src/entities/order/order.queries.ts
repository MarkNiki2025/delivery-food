import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import { getOrder, quoteOrder } from './order.api';
import type { QuoteRequest } from './order.types';

export const orderKeys = {
  all: ['orders'] as const,
  quote: (body: QuoteRequest) => [...orderKeys.all, 'quote', body] as const,
  detail: (id: string) => [...orderKeys.all, 'detail', id] as const,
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
