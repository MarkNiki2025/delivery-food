'use client';

import { useMutation } from '@tanstack/react-query';
import { login } from '../auth.api';
import { useAuthStore } from '../model/auth.store';

export function useLogin() {
  const setSession = useAuthStore((state) => state.setSession);
  return useMutation({ mutationFn: login, onSuccess: setSession });
}
