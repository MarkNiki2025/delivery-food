'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import { adminComplaintsListQuery } from '@/entities/admin-complaint/admin-complaint.queries';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/shared/lib/utils';

const TABS = [
  { href: '/admin/live', key: 'live' },
  { href: '/admin/orders', key: 'orders' },
  { href: '/admin/complaints', key: 'complaints' },
  { href: '/admin/stats', key: 'stats' },
  { href: '/admin/users', key: 'users' },
] as const;

export function AdminNav() {
  const t = useTranslations('admin.nav');
  const tAdmin = useTranslations('admin');
  const pathname = usePathname();
  const openComplaints = useInfiniteQuery(adminComplaintsListQuery('OPEN'));
  const firstPage = openComplaints.data?.pages[0];
  const openCount =
    firstPage && firstPage.items.length > 0 ? `${firstPage.items.length}${firstPage.nextCursor ? '+' : ''}` : null;

  return (
    <nav aria-label={tAdmin('navLabel')} className="border-b bg-card">
      <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4">
        {TABS.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition-colors',
                active
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {t(tab.key)}
              {tab.key === 'complaints' && openCount && (
                <Badge variant="destructive" className="ml-1.5">
                  {openCount}
                </Badge>
              )}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
