'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { deliverOrder, pickUpOrder } from '@/entities/courier/courier.api';
import { courierKeys } from '@/entities/courier/courier.queries';
import { useHryvnias } from '@/features/currency/hooks/useMoney';
import { toApiError } from '@/shared/api/api-error';

export function useDeliveryActions() {
  const queryClient = useQueryClient();
  const t = useTranslations('courier.active');
  const tErrors = useTranslations('errors');
  const money = useHryvnias();

  const invalidate = () => queryClient.invalidateQueries({ queryKey: courierKeys.me });

  const pickUp = useMutation({
    mutationFn: pickUpOrder,
    onSuccess: invalidate,
    onError: (error) => {
      toast.error(tErrors(toApiError(error).code));
      invalidate();
    },
  });

  const deliver = useMutation({
    mutationFn: deliverOrder,
    onSuccess: (order) => {
      toast.success(t('delivered', { amount: money(order.courierEarning ?? 0) }));
      invalidate();
    },
    onError: (error) => {
      toast.error(tErrors(toApiError(error).code));
      invalidate();
    },
  });

  return { pickUp, deliver };
}
