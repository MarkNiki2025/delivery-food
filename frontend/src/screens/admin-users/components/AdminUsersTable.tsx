'use client';

import { useFormatter, useTranslations } from 'next-intl';
import { Badge } from '@/components/ui/badge';
import type { AdminUserRow } from '@/entities/admin-user/admin-user.types';
import { useRouter } from '@/i18n/navigation';
import { cn } from '@/shared/lib/utils';

type AdminUsersTableProps = {
  users: AdminUserRow[];
};

export function AdminUsersTable({ users }: AdminUsersTableProps) {
  const t = useTranslations('admin.users');
  const tRole = useTranslations('admin.users.roles');
  const format = useFormatter();
  const router = useRouter();

  if (users.length === 0) {
    return <p className="rounded-2xl border bg-card p-8 text-center text-muted-foreground">{t('empty')}</p>;
  }

  return (
    <div className="overflow-x-auto rounded-2xl border bg-card">
      <table className="w-full text-left text-sm">
        <thead className="border-b text-muted-foreground">
          <tr>
            <th className="px-4 py-3 font-medium">{t('columns.user')}</th>
            <th className="px-4 py-3 font-medium">{t('columns.role')}</th>
            <th className="px-4 py-3 font-medium">{t('columns.createdAt')}</th>
            <th className="px-4 py-3 font-medium">{t('columns.ordersCount')}</th>
          </tr>
        </thead>
        <tbody>
          {users.map((user) => {
            const clickable = user.role === 'CLIENT';
            const goToOrders = () => router.push({ pathname: '/admin/orders', query: { q: user.email } });
            return (
              <tr
                key={user.id}
                tabIndex={clickable ? 0 : undefined}
                role={clickable ? 'link' : undefined}
                onClick={clickable ? goToOrders : undefined}
                onKeyDown={
                  clickable
                    ? (event) => {
                        if (event.key !== 'Enter' && event.key !== ' ') return;
                        event.preventDefault();
                        goToOrders();
                      }
                    : undefined
                }
                className={cn(
                  'border-b last:border-0',
                  clickable && 'cursor-pointer hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none',
                )}
              >
                <td className="px-4 py-3">
                  <span className="block font-medium">{user.name}</span>
                  <span className="block text-xs text-muted-foreground">{user.email}</span>
                </td>
                <td className="px-4 py-3">
                  <Badge variant="outline">{tRole(user.role)}</Badge>
                </td>
                <td className="px-4 py-3 text-muted-foreground">
                  {format.dateTime(new Date(user.createdAt), { day: 'numeric', month: 'short', year: 'numeric' })}
                </td>
                <td className="px-4 py-3">{user.ordersCount}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
