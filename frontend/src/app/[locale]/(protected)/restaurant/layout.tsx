import type { ReactNode } from 'react';
import { Header } from '@/components/Header';
import { AuthGuard } from '@/features/auth/components/AuthGuard';

export const instant = false;

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <Header />
      <AuthGuard roles={['RESTAURANT']}>{children}</AuthGuard>
    </>
  );
}
