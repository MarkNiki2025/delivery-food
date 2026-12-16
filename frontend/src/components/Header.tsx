import { ScooterIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { DeliveryAddressLabel } from '@/features/delivery-address/components/DeliveryAddressLabel';
import { Link } from '@/i18n/navigation';
import { LocaleSwitcher } from './LocaleSwitcher';
import { ThemeToggle } from './ThemeToggle';
import { UserMenu } from './UserMenu';

export function Header() {
  const t = useTranslations('common');

  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
        <Link
          href="/restaurants"
          className="flex items-center gap-2 rounded-md text-xl font-bold text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <ScooterIcon className="size-6" aria-hidden />
          {t('appName')}
        </Link>
        <DeliveryAddressLabel />
        <div className="ml-auto flex items-center gap-2">
          <LocaleSwitcher />
          <ThemeToggle />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
