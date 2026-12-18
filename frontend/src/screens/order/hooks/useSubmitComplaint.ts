'use client';

import { useMutation } from '@tanstack/react-query';
import { submitComplaint } from '@/entities/complaint/complaint.api';
import type { ComplaintRequest } from '@/entities/complaint/complaint.types';
import { toApiError } from '@/shared/api/api-error';

export function useSubmitComplaint(orderId: string, onDone: () => void) {
  return useMutation({
    mutationFn: (body: ComplaintRequest) => submitComplaint(orderId, body),
    onSuccess: onDone,
    onError: (error) => {
      if (toApiError(error).code === 'COMPLAINT_EXISTS') onDone();
    },
  });
}
