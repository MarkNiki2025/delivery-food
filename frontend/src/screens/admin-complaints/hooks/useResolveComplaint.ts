'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { resolveAdminComplaint } from '@/entities/admin-complaint/admin-complaint.api';
import { adminComplaintKeys } from '@/entities/admin-complaint/admin-complaint.queries';
import type { ResolveComplaintRequest } from '@/entities/admin-complaint/admin-complaint.types';
import { adminOrderKeys } from '@/entities/admin-order/admin-order.queries';
import { toApiError } from '@/shared/api/api-error';

export function useResolveComplaint(onDone: () => void) {
  const tErrors = useTranslations('errors');
  const queryClient = useQueryClient();

  const invalidateLists = () => {
    void queryClient.invalidateQueries({ queryKey: adminComplaintKeys.list('OPEN') });
    void queryClient.invalidateQueries({ queryKey: adminComplaintKeys.list('RESOLVED') });
    void queryClient.invalidateQueries({ queryKey: adminComplaintKeys.list('REJECTED') });
  };

  return useMutation({
    mutationFn: ({ id, ...body }: ResolveComplaintRequest & { id: string }) => resolveAdminComplaint(id, body),
    onSuccess: () => {
      invalidateLists();
      void queryClient.invalidateQueries({ queryKey: adminOrderKeys.all });
      onDone();
    },
    onError: (error) => {
      const failure = toApiError(error);
      toast.error(tErrors(failure.code));
      if (failure.code === 'COMPLAINT_ALREADY_RESOLVED') {
        invalidateLists();
        onDone();
      }
    },
  });
}
