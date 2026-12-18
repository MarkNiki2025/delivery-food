import type { ReactNode } from 'react';
import { Header } from '@/components/Header';
import { AuthGuard } from '@/features/auth/components/AuthGuard';
import { AdminNav } from '@/screens/admin-shell/components/AdminNav';

export const instant = false;

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <Header />
      <AuthGuard roles={['ADMIN']}>
        <AdminNav />
        {children}
      </AuthGuard>
    </>
  );
}
