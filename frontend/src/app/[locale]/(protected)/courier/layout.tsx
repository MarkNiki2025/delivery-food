import type { ReactNode } from 'react';
import { CourierBalance } from '@/components/CourierBalance';
import { UserMenu } from '@/components/UserMenu';
import { AuthGuard } from '@/features/auth/components/AuthGuard';

export const instant = false;

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard roles={['COURIER']}>
      <div className="mx-auto flex min-h-dvh max-w-md flex-col">
        <div className="flex h-12 items-center justify-between gap-2 border-b px-4">
          <CourierBalance />
          <UserMenu />
        </div>
        {children}
      </div>
    </AuthGuard>
  );
}
