'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { quoteOrder } from '@/entities/order/order.api';
import { orderKeys } from '@/entities/order/order.queries';
import type { PromoErrorCode, QuoteRequest } from '@/entities/order/order.types';

export class PromoRejectedError extends Error {
  constructor(readonly code: PromoErrorCode) {
    super(code);
  }
}

export function useApplyPromo(onApplied: (code: string) => void) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ request, code }: { request: QuoteRequest; code: string }) => {
      const quote = await quoteOrder({ ...request, promoCode: code });
      if (!quote.promo) throw new PromoRejectedError('PROMO_NOT_FOUND');
      if (!quote.promo.applied) throw new PromoRejectedError(quote.promo.error);
      return { request, quote, code: quote.promo.code };
    },
    onSuccess: ({ request, quote, code }) => {
      queryClient.setQueryData(orderKeys.quote({ ...request, promoCode: code }), quote);
      onApplied(code);
    },
  });
}
