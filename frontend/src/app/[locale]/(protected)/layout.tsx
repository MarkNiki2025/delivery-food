import { Suspense, type ReactNode } from 'react';
import { AuthGuard } from '@/features/auth/components/AuthGuard';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <Suspense>
      <AuthGuard>{children}</AuthGuard>
    </Suspense>
  );
}
