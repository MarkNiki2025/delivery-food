'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { acceptOffer, declineOffer } from '@/entities/courier/courier.api';
import { courierKeys } from '@/entities/courier/courier.queries';
import { toApiError } from '@/shared/api/api-error';

export function useOfferActions() {
  const queryClient = useQueryClient();
  const tErrors = useTranslations('errors');

  const invalidate = () => queryClient.invalidateQueries({ queryKey: courierKeys.me });

  const accept = useMutation({
    mutationFn: acceptOffer,
    onSuccess: invalidate,
    onError: (error) => {
      toast.error(tErrors(toApiError(error).code));
      invalidate();
    },
  });

  const decline = useMutation({
    mutationFn: declineOffer,
    onSuccess: invalidate,
    onError: (error) => {
      toast.error(tErrors(toApiError(error).code));
      invalidate();
    },
  });

  return { accept, decline };
}
