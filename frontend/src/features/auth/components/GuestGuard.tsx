'use client';

import { useEffect, type ReactNode } from 'react';
import { useRouter } from '@/i18n/navigation';
import { useAuthStore } from '../model/auth.store';
import { roleHomePath, safeRedirectPath } from '../role-home';

export function GuestGuard({ children }: { children: ReactNode }) {
  const { status, user } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (status !== 'authenticated' || !user) return;
    const redirect = safeRedirectPath(
      new URLSearchParams(window.location.search).get('redirect'),
      window.location.origin,
    );
    router.replace(redirect ?? roleHomePath(user.role));
  }, [status, user, router]);

  if (status === 'authenticated') return null;
  return children;
}
