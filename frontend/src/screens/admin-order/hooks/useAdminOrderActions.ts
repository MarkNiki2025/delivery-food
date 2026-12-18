'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { cancelAdminOrder } from '@/entities/admin-order/admin-order.api';
import { adminOrderKeys } from '@/entities/admin-order/admin-order.queries';
import type { AdminOrderDetails, CancelAdminOrderRequest } from '@/entities/admin-order/admin-order.types';
import { toApiError } from '@/shared/api/api-error';

export function useAdminOrderActions(orderId: string) {
  const t = useTranslations('admin.orderDetails.cancel');
  const tErrors = useTranslations('errors');
  const queryClient = useQueryClient();

  const cancel = useMutation({
    mutationFn: (body: CancelAdminOrderRequest) => cancelAdminOrder(orderId, body),
    onSuccess: (order: AdminOrderDetails) => {
      queryClient.setQueryData(adminOrderKeys.detail(orderId), order);
      void queryClient.invalidateQueries({ queryKey: adminOrderKeys.live });
      toast.success(t('success'));
    },
    onError: (error: unknown) => {
      const failure = toApiError(error);
      if (failure.code === 'INVALID_TRANSITION') {
        toast.error(t('notCancellable'));
        void queryClient.invalidateQueries({ queryKey: adminOrderKeys.detail(orderId) });
        return;
      }
      toast.error(tErrors(failure.code));
    },
  });

  return { cancel };
}
