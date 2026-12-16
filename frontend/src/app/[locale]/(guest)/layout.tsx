import type { ReactNode } from 'react';
import { Header } from '@/components/Header';
import { GuestGuard } from '@/features/auth/components/GuestGuard';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <Header />
      <GuestGuard>{children}</GuestGuard>
    </>
  );
}
