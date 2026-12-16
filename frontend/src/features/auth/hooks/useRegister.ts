'use client';

import { useMutation } from '@tanstack/react-query';
import { register } from '../auth.api';
import { useAuthStore } from '../model/auth.store';

export function useRegister() {
  const setSession = useAuthStore((state) => state.setSession);
  return useMutation({ mutationFn: register, onSuccess: setSession });
}
