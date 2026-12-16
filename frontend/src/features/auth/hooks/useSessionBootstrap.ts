'use client';

import { useTranslations } from 'next-intl';
import { useEffect } from 'react';
import { toast } from 'sonner';
import { toApiError } from '@/shared/api/api-error';
import { onSessionExpired } from '@/shared/api/token-store';
import { refreshSession } from '../auth.api';
import { useAuthStore } from '../model/auth.store';

export function useSessionBootstrap(): void {
  const t = useTranslations('errors');

  useEffect(() => {
    const { setSession, clear } = useAuthStore.getState();
    let cancelled = false;
    refreshSession()
      .then((response) => {
        if (!cancelled) setSession(response);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        clear();
        if (toApiError(error).code === 'NETWORK') toast.error(t('NETWORK'));
      });
    const unsubscribe = onSessionExpired(clear);
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [t]);
}
