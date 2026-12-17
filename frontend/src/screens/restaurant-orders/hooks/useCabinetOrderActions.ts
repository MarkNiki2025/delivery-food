'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import {
  acceptOrder,
  type CabinetOrdersPage,
  markOrderReady,
  type RejectReason,
  rejectOrder,
} from '@/entities/cabinet-order/cabinet-order.api';
import { cabinetOrderKeys, isOnBoard } from '@/entities/cabinet-order/cabinet-order.queries';
import type { Order } from '@/entities/order/order.types';
import { toApiError } from '@/shared/api/api-error';

export function useCabinetOrderActions() {
  const t = useTranslations('cabinet.toast');
  const tErrors = useTranslations('errors');
  const queryClient = useQueryClient();

  const onSuccess = (order: Order) => {
    queryClient.setQueryData<CabinetOrdersPage>(cabinetOrderKeys.board(), (page) =>
      page && {
        ...page,
        items: isOnBoard(order.status)
          ? page.items.map((item) => (item.id === order.id ? order : item))
          : page.items.filter((item) => item.id !== order.id),
      },
    );
    void queryClient.invalidateQueries({ queryKey: cabinetOrderKeys.board() });
  };

  const onError = (error: unknown) => {
    const failure = toApiError(error);
    if (failure.code === 'INVALID_TRANSITION') {
      toast.error(t('changed'));
      void queryClient.invalidateQueries({ queryKey: cabinetOrderKeys.board() });
      return;
    }
    toast.error(tErrors(failure.code));
  };

  const accept = useMutation({ mutationFn: acceptOrder, onSuccess, onError });
  const ready = useMutation({ mutationFn: markOrderReady, onSuccess, onError });
  const reject = useMutation({
    mutationFn: ({ id, ...body }: { id: string; reason: RejectReason; comment?: string }) => rejectOrder(id, body),
    onSuccess: (order: Order) => {
      onSuccess(order);
      toast.success(t('rejected'));
    },
    onError,
  });

  return { accept, ready, reject };
}
