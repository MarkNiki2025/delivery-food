'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { goOffline, goOnline } from '@/entities/courier/courier.api';
import { courierKeys } from '@/entities/courier/courier.queries';
import { toApiError } from '@/shared/api/api-error';

export function useShift() {
  const queryClient = useQueryClient();
  const tErrors = useTranslations('errors');

  const online = useMutation({
    mutationFn: goOnline,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: courierKeys.me }),
    onError: (error) => toast.error(tErrors(toApiError(error).code)),
  });

  const offline = useMutation({
    mutationFn: goOffline,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: courierKeys.me }),
    onError: (error) => toast.error(tErrors(toApiError(error).code)),
  });

  return { online, offline };
}
