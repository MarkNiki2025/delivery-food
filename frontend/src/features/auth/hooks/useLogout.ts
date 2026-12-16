'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@/i18n/navigation';
import { logout } from '../auth.api';
import { useAuthStore } from '../model/auth.store';

export function useLogout() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const clear = useAuthStore((state) => state.clear);

  return useMutation({
    mutationFn: logout,
    onSettled: () => {
      clear();
      queryClient.clear();
      router.replace('/login');
    },
  });
}
