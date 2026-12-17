'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { cancelOrder } from '@/entities/order/order.api';
import { orderKeys } from '@/entities/order/order.queries';
import { toApiError } from '@/shared/api/api-error';

export function useCancelOrder(id: string, onDone: () => void) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => cancelOrder(id),
    onSuccess: (order) => {
      queryClient.setQueryData(orderKeys.detail(id), order);
      queryClient.removeQueries({ queryKey: orderKeys.payment(id) });
      onDone();
    },
    onError: (error) => {
      if (toApiError(error).code === 'ORDER_NOT_CANCELLABLE') {
        void queryClient.invalidateQueries({ queryKey: orderKeys.detail(id) });
      }
    },
  });
}
