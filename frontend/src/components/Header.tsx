"use client"
import { ScooterIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Suspense } from 'react';
import { CartSheet } from '@/features/cart/components/CartSheet';
import { useAuthStore } from '@/features/auth/model/auth.store';
import { roleHomePath } from '@/features/auth/role-home';
import { DeliveryAddressLabel } from '@/features/delivery-address/components/DeliveryAddressLabel';
import { Link } from '@/i18n/navigation';
import { LocaleSwitcher } from './LocaleSwitcher';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

export function Header() {
  const t = useTranslations('common');
  const user = useAuthStore((state) => state.user);
  const logoHref = user ? roleHomePath(user.role) : '/restaurants';

  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 ">
        <Link
          href={logoHref}
          className="flex items-center gap-2 rounded-md text-xl font-bold text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <ScooterIcon className="size-6" aria-hidden />
          <span className="sm:hidden">QBite</span>
          <span className="hidden sm:inline">QuickBite</span>
        </Link>
        <DeliveryAddressLabel />
        <div className="ml-auto flex items-center gap-2">
          <Suspense fallback={<div className="h-8 w-24 rounded-full border bg-card" />}>
            <LocaleSwitcher />
          </Suspense>
          <CartSheet />
          <ThemeToggle />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
