'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { AdminOrdersTable } from '@/components/AdminOrdersTable';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { adminOrdersListQuery } from '@/entities/admin-order/admin-order.queries';
import { AdminOrdersFilters } from './components/AdminOrdersFilters';
import { useAdminOrdersFilters } from './hooks/useAdminOrdersFilters';

export function AdminOrdersScreen() {
  const t = useTranslations('admin.orders');
  const { filters, setFilters, allStatuses } = useAdminOrdersFilters();
  const query = useInfiniteQuery(
    adminOrdersListQuery({
      status: filters.status,
      q: filters.q || undefined,
      from: filters.from ?? undefined,
      to: filters.to ?? undefined,
    }),
  );
  const orders = query.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <main className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6">
      <h1 className="text-2xl font-bold">{t('title')}</h1>

      <AdminOrdersFilters filters={filters} allStatuses={allStatuses} onChange={setFilters} />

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
          <AdminOrdersTable orders={orders} />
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
