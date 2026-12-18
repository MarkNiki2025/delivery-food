'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { adminUsersListQuery } from '@/entities/admin-user/admin-user.queries';
import { AdminUsersFilters } from './components/AdminUsersFilters';
import { AdminUsersTable } from './components/AdminUsersTable';
import { useAdminUsersFilters } from './hooks/useAdminUsersFilters';

export function AdminUsersScreen() {
  const t = useTranslations('admin.users');
  const { filters, setFilters, allRoles } = useAdminUsersFilters();
  const query = useInfiniteQuery(adminUsersListQuery({ q: filters.q || undefined, role: filters.role ?? undefined }));
  const users = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">{t('title')}</h1>

      <AdminUsersFilters filters={filters} allRoles={allRoles} onChange={setFilters} />

      {query.isPending && (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-14 rounded-xl" />
          ))}
        </div>
      )}

      {query.isError && (
        <div role="alert" className="flex flex-col items-center gap-3 rounded-2xl border bg-card p-10 text-center">
          <p className="font-medium">{t('loadError')}</p>
          <Button variant="outline" onClick={() => query.refetch()}>
            {t('retry')}
          </Button>
        </div>
      )}

      {query.isSuccess && (
        <>
          <AdminUsersTable users={users} />
          {query.hasNextPage && (
            <Button
              variant="outline"
              size="lg"
              className="self-center"
              disabled={query.isFetchingNextPage}
              onClick={() => query.fetchNextPage()}
            >
              {t('loadMore')}
            </Button>
          )}
        </>
      )}
    </main>
  );
}
