'use client';

import { useEffect, type ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';
import { usePathname, useRouter } from '@/i18n/navigation';
import type { Role } from '../auth.types';
import { useAuthStore } from '../model/auth.store';
import { roleHomePath } from '../role-home';

type AuthGuardProps = { roles?: Role[]; children: ReactNode };

export function AuthGuard({ roles, children }: AuthGuardProps) {
  const { status, user } = useAuthStore();
  const router = useRouter();
  const pathname = usePathname();
  const roleAllowed = !roles || (user !== null && roles.includes(user.role));

  useEffect(() => {
    if (status === 'guest') {
      router.replace({ pathname: '/login', query: { redirect: pathname } });
    } else if (status === 'authenticated' && user && !roleAllowed) {
      router.replace(roleHomePath(user.role));
    }
  }, [status, user, roleAllowed, router, pathname]);

  if (status !== 'authenticated' || !roleAllowed) {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-4 p-8">
        <Skeleton className="h-8 w-1/3" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  return children;
}
