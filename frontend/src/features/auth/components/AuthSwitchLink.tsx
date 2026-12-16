'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { Link } from '@/i18n/navigation';

type AuthSwitchLinkProps = { pathname: '/login' | '/register'; children: ReactNode };

const CLASS_NAME = 'text-primary underline-offset-4 hover:underline';

export function AuthSwitchLink({ pathname, children }: AuthSwitchLinkProps) {
  return (
    <Suspense
      fallback={
        <Link href={pathname} className={CLASS_NAME}>
          {children}
        </Link>
      }
    >
      <LinkWithRedirect pathname={pathname}>{children}</LinkWithRedirect>
    </Suspense>
  );
}

function LinkWithRedirect({ pathname, children }: AuthSwitchLinkProps) {
  const redirect = useSearchParams().get('redirect');

  return (
    <Link href={redirect ? { pathname, query: { redirect } } : pathname} className={CLASS_NAME}>
      {children}
    </Link>
  );
}
